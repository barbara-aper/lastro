// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./Types.sol";
import "./interfaces/IFactCheckHub.sol";
import "./interfaces/IClaimCase.sol";
import "./ClaimCase.sol";

/// @title FactCheckHub
/// @notice Contrato principal do Lastro: factory de ClaimCase (um por alegacao), registro de
///         agencias credenciadas, reputacao on-chain e orquestracao da finalizacao dos casos.
/// @dev RESPONSAVEL: Pessoa A. Os cabecalhos @dev de cada funcao descrevem as regras
///      (ver tambem docs/guia-do-projeto.md e docs/decisoes.md).
contract FactCheckHub is IFactCheckHub {
    // =====================================================================
    //  ERROS (sugestao: use "revert NomeDoErro();" em vez de strings, economiza bytecode)
    // =====================================================================
    error NotOwner();                          // chamador nao e o dono
    error NotAccreditedAgency();               // chamador nao e agencia credenciada
    error ZeroAddress();                       // endereco zero nao permitido
    error AlreadyAccredited();                 // agencia ja esta credenciada
    error NotCurrentlyAccredited();            // tentativa de descredenciar quem nao esta credenciada
    error InvalidConfig();                     // parametros de configuracao invalidos
    error InvalidContentHash();                // contentHash == bytes32(0)
    error EmptySnapshotCid();                  // snapshotCid vazio
    error ClaimAlreadyExists(address existingCase); // ja existe caso para esse contentHash
    error ClaimNotFound();                     // nao existe caso para esse contentHash
    error CaseNotFinalizable();                // canFinalize() ainda e false

    // =====================================================================
    //  CONSTANTES DE REPUTACAO (valores SUGERIDOS: a dupla pode ajustar)
    // =====================================================================
    int256 public constant INITIAL_REPUTATION = 100;          // pontuacao no primeiro credenciamento
    int256 public constant REP_AUTHOR_UPHELD_UNCONTESTED = 2; // autor: veredito mantido sem contestacao
    int256 public constant REP_AUTHOR_UPHELD_CONTESTED = 5;   // autor: veredito mantido apos contestacao
    int256 public constant REP_AUTHOR_REVERTED = -20;         // autor: veredito revertido
    int256 public constant REP_CONTESTANT_WON = 8;            // contestante: contestacao aceita
    int256 public constant REP_CONTESTANT_LOST = -5;          // contestante: contestacao rejeitada
    int256 public constant REP_REVIEWER_MAJORITY = 3;         // revisor que votou no veredito vencedor

    // =====================================================================
    //  ESTADO
    // =====================================================================
    address public owner;                                  // administra credenciamento e configuracao
    Config public config;                                  // configuracao vigente (copiada para cada caso novo)

    mapping(address => AgencyInfo) internal _agencies;     // dados de cada agencia
    address[] internal _agencyList;                        // todas as agencias ja credenciadas (para listar)

    mapping(bytes32 => address) public caseOf;             // contentHash => endereco do ClaimCase
    address[] internal _cases;                             // todos os casos criados, em ordem

    // =====================================================================
    //  EVENTOS (ja declarados: so falta emitir nos lugares certos)
    // =====================================================================

    /// @notice Uma agencia foi credenciada (ou recredenciada).
    event AgencyAccredited(address indexed agency);

    /// @notice Uma agencia foi descredenciada (o historico e a reputacao permanecem).
    event AgencyRevoked(address indexed agency);

    /// @notice Uma alegacao foi submetida e seu ClaimCase foi criado.
    event ClaimSubmitted(
        bytes32 indexed contentHash,
        address indexed claimCase,
        address indexed author,
        string snapshotCid
    );

    /// @notice A reputacao de uma agencia mudou.
    event ReputationUpdated(address indexed agency, int256 newReputation);

    /// @notice A configuracao do protocolo foi alterada (vale so para casos novos).
    event ConfigUpdated(Config newConfig);

    /// @notice A propriedade do Hub foi transferida.
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);

    // =====================================================================
    //  MODIFIERS (cada um deve terminar com "_;" depois das verificacoes)
    // =====================================================================

    /// @notice Restringe a funcao ao dono do Hub.
    /// @dev revert NotOwner se msg.sender != owner.
    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    /// @notice Restringe a funcao a agencias atualmente credenciadas.
    /// @dev revert NotAccreditedAgency se !_agencies[msg.sender].accredited.
    modifier onlyAccredited() {
        if (!_agencies[msg.sender].accredited) revert NotAccreditedAgency();
        _;
    }

    /// @notice Exige que exista um caso para o contentHash informado.
    /// @dev revert ClaimNotFound se caseOf[contentHash_] == address(0).
    modifier caseExists(bytes32 contentHash_) {
        if (caseOf[contentHash_] == address(0)) revert ClaimNotFound();
        _;
    }

    // =====================================================================
    //  CONSTRUTOR E ADMINISTRACAO (dono)
    // =====================================================================

    /// @notice Implanta o Hub com a configuracao inicial do protocolo.
    /// @dev owner = msg.sender; valide e grave initialConfig (mesmas regras de setConfig).
    ///      Valores tipicos para a demonstracao na Sepolia: janelas curtas (minutos) e
    ///      minStake pequeno (ex.: 0.001 ether), para dar para testar o fluxo inteiro.
    constructor(Config memory initialConfig) {
        _validateConfig(initialConfig);
        owner = msg.sender;
        config = initialConfig;
    }

    /// @notice Transfere a propriedade do Hub para outro endereco.
    /// @dev Modifier: onlyOwner. Requisito: newOwner != address(0) (ZeroAddress).
    ///      Evento: OwnershipTransferred.
    function transferOwnership(address newOwner) external onlyOwner {
        if (newOwner == address(0)) revert ZeroAddress();
        address previousOwner = owner;
        owner = newOwner;
        emit OwnershipTransferred(previousOwner, newOwner);
    }

    /// @notice Credencia uma agencia, que passa a poder submeter alegacoes, contestar e revisar.
    /// @dev Modifier: onlyOwner. Requisitos: agency != address(0); ainda nao credenciada
    ///      (AlreadyAccredited).
    ///      Efeitos: se accreditedAt == 0 (primeira vez): accreditedAt = block.timestamp,
    ///      reputation = INITIAL_REPUTATION e adiciona a _agencyList. Em recredenciamento,
    ///      preserva reputacao e historico. Em ambos: accredited = true.
    ///      Evento: AgencyAccredited (e ReputationUpdated na primeira vez).
    function accreditAgency(address agency) external onlyOwner {
        if (agency == address(0)) revert ZeroAddress();
        AgencyInfo storage info = _agencies[agency];
        if (info.accredited) revert AlreadyAccredited();

        info.accredited = true;
        bool firstTime = info.accreditedAt == 0;
        if (firstTime) {
            info.accreditedAt = uint64(block.timestamp);
            info.reputation = INITIAL_REPUTATION;
            _agencyList.push(agency);
        }

        emit AgencyAccredited(agency);
        if (firstTime) emit ReputationUpdated(agency, INITIAL_REPUTATION);
    }

    /// @notice Descredencia uma agencia.
    /// @dev Modifier: onlyOwner. Requisito: agencia atualmente credenciada (NotCurrentlyAccredited).
    ///      Efeitos: accredited = false. NAO apaga reputacao nem historico, e casos em andamento
    ///      continuam existindo (so que a agencia perde a permissao de novas acoes, pois os
    ///      modifiers do ClaimCase consultam isAccredited).
    ///      Evento: AgencyRevoked.
    function revokeAgency(address agency) external onlyOwner {
        AgencyInfo storage info = _agencies[agency];
        if (!info.accredited) revert NotCurrentlyAccredited();
        info.accredited = false;
        emit AgencyRevoked(agency);
    }

    /// @notice Atualiza a configuracao do protocolo (vale apenas para casos criados depois).
    /// @dev Modifier: onlyOwner. Requisitos (InvalidConfig): contestationWindow > 0;
    ///      reviewWindow > 0; panelSize > 0; minVotes > 0 e minVotes <= panelSize.
    ///      Evento: ConfigUpdated.
    function setConfig(Config calldata newConfig) external onlyOwner {
        _validateConfig(newConfig);
        config = newConfig;
        emit ConfigUpdated(newConfig);
    }

    // =====================================================================
    //  FACTORY: CRIACAO E FINALIZACAO DE CASOS
    // =====================================================================

    /// @notice Registra uma nova alegacao e cria o ClaimCase que cuidara do seu ciclo de vida.
    /// @dev Modifier: onlyAccredited (quem submete passa a ser o autor do caso).
    ///      Requisitos: contentHash_ != bytes32(0) (InvalidContentHash); snapshotCid_ nao vazio
    ///      (EmptySnapshotCid); caseOf[contentHash_] == address(0), senao
    ///      revert ClaimAlreadyExists(caseOf[contentHash_]) (impede alegacoes duplicadas).
    ///      Efeitos: cria "new ClaimCase(address(this), contentHash_, snapshotCid_, msg.sender,
    ///      config)"; grava caseOf[contentHash_] e adiciona a _cases.
    ///      Evento: ClaimSubmitted. Retorna o endereco do novo caso.
    ///      Obs.: o contentHash e o keccak256 da URL canonica do conteudo, calculado na interface.
    function submitClaim(bytes32 contentHash_, string calldata snapshotCid_)
        external
        onlyAccredited
        returns (address claimCase)
    {
        if (contentHash_ == bytes32(0)) revert InvalidContentHash();
        if (bytes(snapshotCid_).length == 0) revert EmptySnapshotCid();
        address existing = caseOf[contentHash_];
        if (existing != address(0)) revert ClaimAlreadyExists(existing);

        claimCase = address(new ClaimCase(address(this), contentHash_, snapshotCid_, msg.sender, config));
        caseOf[contentHash_] = claimCase;
        _cases.push(claimCase);

        emit ClaimSubmitted(contentHash_, claimCase, msg.sender, snapshotCid_);
    }

    /// @notice Finaliza um caso cujo prazo acabou: apura, atualiza reputacao e liquida a caucao.
    /// @dev Pode ser chamada por qualquer um (depois do prazo, qualquer pessoa ajuda a fechar).
    ///      Modifier: caseExists(contentHash_).
    ///      Passos, nesta ordem:
    ///      1) claim = IClaimCase(caseOf[contentHash_]); require claim.canFinalize()
    ///         (CaseNotFinalizable);
    ///      2) claim.finalize();
    ///      3) _applyReputation(claim);
    ///      4) claim.settleStake().
    ///      Como canFinalize() vira false apos Finalized, uma segunda chamada falha sozinha.
    ///      Os eventos CaseFinalized e StakeSettled sao emitidos pelo proprio ClaimCase;
    ///      aqui sai ReputationUpdated (via _changeReputation).
    function finalizeCase(bytes32 contentHash_) external caseExists(contentHash_) {
        IClaimCase claim = IClaimCase(caseOf[contentHash_]);
        if (!claim.canFinalize()) revert CaseNotFinalizable();

        claim.finalize();
        _applyReputation(claim);
        claim.settleStake();
    }

    // =====================================================================
    //  LEITURAS
    // =====================================================================

    /// @notice Diz se um endereco e uma agencia atualmente credenciada (usada pelos ClaimCase).
    /// @dev Retorna _agencies[agency].accredited.
    function isAccredited(address agency) external view override returns (bool ok) {
        return _agencies[agency].accredited;
    }

    /// @notice Dados e reputacao de uma agencia.
    /// @dev Retorna _agencies[agency] (struct AgencyInfo).
    function getAgency(address agency) external view returns (AgencyInfo memory info) {
        return _agencies[agency];
    }

    /// @notice Quantidade de agencias ja credenciadas (inclui as descredenciadas).
    /// @dev Retorna _agencyList.length.
    function agenciesCount() external view returns (uint256 count) {
        return _agencyList.length;
    }

    /// @notice Lista paginada de agencias (a interface monta o ranking de reputacao com isso).
    /// @dev Retorna ate "limit" enderecos de _agencyList a partir de "offset". Se offset >=
    ///      tamanho da lista, retorna array vazio; limite o tamanho da pagina ao que sobrar.
    function listAgencies(uint256 offset, uint256 limit) external view returns (address[] memory page) {
        return _page(_agencyList, offset, limit);
    }

    /// @notice Quantidade de casos criados.
    /// @dev Retorna _cases.length.
    function casesCount() external view returns (uint256 count) {
        return _cases.length;
    }

    /// @notice Lista paginada dos enderecos dos casos, do mais antigo ao mais novo.
    /// @dev Mesma logica de paginacao de listAgencies, sobre _cases.
    function listCases(uint256 offset, uint256 limit) external view returns (address[] memory page) {
        return _page(_cases, offset, limit);
    }

    // =====================================================================
    //  FUNCOES INTERNAS (paginacao, configuracao e reputacao)
    // =====================================================================

    /// @dev Paginacao comum a listAgencies e listCases: copia ate "limit" itens de "list" a
    ///      partir de "offset". offset >= list.length ou limit == 0 => array vazio; a ultima
    ///      pagina vem menor quando sobram menos que "limit" itens.
    function _page(address[] storage list, uint256 offset, uint256 limit)
        internal
        view
        returns (address[] memory page)
    {
        uint256 total = list.length;
        if (offset >= total) return new address[](0);

        uint256 size = total - offset;
        if (size > limit) size = limit;

        page = new address[](size);
        for (uint256 i = 0; i < size; i++) {
            page[i] = list[offset + i];
        }
    }

    /// @dev Regras de validacao comuns ao construtor e ao setConfig (revert InvalidConfig):
    ///      contestationWindow > 0; reviewWindow > 0; panelSize > 0; 0 < minVotes <= panelSize.
    ///      minStake pode ser 0 (o settleStake do ClaimCase trata caucao zero).
    function _validateConfig(Config memory c) internal pure {
        if (
            c.contestationWindow == 0 ||
            c.reviewWindow == 0 ||
            c.panelSize == 0 ||
            c.minVotes == 0 ||
            c.minVotes > c.panelSize
        ) revert InvalidConfig();
    }

    /// @dev Aplica as regras de reputacao de um caso JA finalizado. Leia do claim: outcome(),
    ///      author(), contestant(), finalVerdict(), getPanel() e voteOf(revisor). Regras sugeridas
    ///      (constantes acima):
    ///      - Upheld sem contestante: autor +REP_AUTHOR_UPHELD_UNCONTESTED; verdictsUpheld++.
    ///      - Upheld com contestante: autor +REP_AUTHOR_UPHELD_CONTESTED; verdictsUpheld++;
    ///        contestante +REP_CONTESTANT_LOST (negativo).
    ///      - Reverted: autor +REP_AUTHOR_REVERTED (negativo); verdictsReverted++;
    ///        contestante +REP_CONTESTANT_WON.
    ///      - Inconclusive: sem mudanca de reputacao.
    ///      - Em Upheld (com contestante) e Reverted, cada revisor QUE VOTOU tem reviewsDone++
    ///        (decisao D14: membro do painel que nao votou nao conta); se votou no
    ///        finalVerdict: reviewsWithMajority++ e +REP_REVIEWER_MAJORITY.
    ///      - O autor tem verdictsPublished++ em todo caso finalizado (inclusive Inconclusive).
    ///      Agencias descredenciadas tambem recebem os efeitos (D07: o historico continua delas).
    ///      Use _changeReputation para cada alteracao de pontuacao.
    function _applyReputation(IClaimCase claim) internal {
        Outcome result = claim.outcome();
        address author = claim.author();
        address contestant = claim.contestant();
        AgencyInfo storage authorInfo = _agencies[author];

        authorInfo.verdictsPublished++;
        if (result == Outcome.Inconclusive) return;

        if (result == Outcome.Upheld) {
            authorInfo.verdictsUpheld++;
            if (contestant == address(0)) {
                _changeReputation(author, REP_AUTHOR_UPHELD_UNCONTESTED);
                return; // sem contestacao nao ha painel
            }
            _changeReputation(author, REP_AUTHOR_UPHELD_CONTESTED);
            _changeReputation(contestant, REP_CONTESTANT_LOST);
        } else {
            // Outcome.Reverted (finalize nunca deixa outcome == None)
            authorInfo.verdictsReverted++;
            _changeReputation(author, REP_AUTHOR_REVERTED);
            _changeReputation(contestant, REP_CONTESTANT_WON);
        }

        _applyReviewersReputation(claim);
    }

    /// @dev Parte dos revisores em _applyReputation (so chamada em Upheld contestado e Reverted).
    ///      Percorre o painel: quem nao votou (voteOf == None) e ignorado; quem votou tem
    ///      reviewsDone++; quem votou no finalVerdict tem reviewsWithMajority++ e
    ///      +REP_REVIEWER_MAJORITY. O painel tem no maximo panelSize (uint8) membros.
    function _applyReviewersReputation(IClaimCase claim) internal {
        Verdict winner = claim.finalVerdict();
        address[] memory panel = claim.getPanel();

        for (uint256 i = 0; i < panel.length; i++) {
            Verdict vote = claim.voteOf(panel[i]);
            if (vote == Verdict.None) continue;

            AgencyInfo storage info = _agencies[panel[i]];
            info.reviewsDone++;
            if (vote == winner) {
                info.reviewsWithMajority++;
                _changeReputation(panel[i], REP_REVIEWER_MAJORITY);
            }
        }
    }

    /// @dev Soma "delta" (positivo ou negativo) a reputacao da agencia e emite ReputationUpdated
    ///      com o novo valor.
    function _changeReputation(address agency, int256 delta) internal {
        int256 newReputation = _agencies[agency].reputation + delta;
        _agencies[agency].reputation = newReputation;
        emit ReputationUpdated(agency, newReputation);
    }
}

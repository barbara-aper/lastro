// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./Types.sol";
import "./interfaces/IClaimCase.sol";
import "./interfaces/IFactCheckHub.sol";

/// @title ClaimCase
/// @notice Ciclo de vida de UMA checagem: veredito, contestacao com caucao, painel de revisao,
///         votos, apuracao e liquidacao da caucao. Um contrato por alegacao, criado pelo FactCheckHub.
/// @dev RESPONSAVEL: Pessoa B. Este arquivo e um ESQUELETO: os corpos estao vazios de proposito.
///      Cada funcao descreve o que deve fazer. ATENCAO: ate os modifiers serem implementados eles
///      deixam tudo passar (so executam "_;"), entao nenhuma regra de acesso existe ainda.
contract ClaimCase is IClaimCase {
    // =====================================================================
    //  ERROS (sugestao: use "revert NomeDoErro();" em vez de strings, economiza bytecode)
    // =====================================================================
    error NotHub();                    // chamador nao e o FactCheckHub
    error NotAuthor();                 // chamador nao e a agencia autora do caso
    error AuthorNotAllowed();          // autor/contestante tentando atuar onde nao pode
    error NotAccredited();             // chamador nao e agencia credenciada
    error NotPanelMember();            // chamador nao esta no painel
    error WrongState(CaseState actual);// funcao chamada no estado errado
    error ContestationWindowClosed();  // fora da janela de contestacao
    error ReviewDeadlinePassed();      // prazo de revisao encerrado
    error InsufficientStake();         // caucao menor que config.minStake
    error InvalidVerdict();            // Verdict.None nao e valido
    error EmptyCid();                  // CID vazio
    error AlreadyInPanel();            // agencia ja entrou no painel
    error PanelIsFull();               // painel ja tem panelSize membros
    error AlreadyVoted();              // revisor ja votou
    error CannotFinalizeYet();         // canFinalize() ainda e false
    error AlreadySettled();            // caucao ja liquidada
    error NothingToWithdraw();         // sem saldo em credits
    error TransferFailed();            // envio de ETH falhou
    error ReentrantWithdrawal();       // saque reentrante

    // =====================================================================
    //  ESTADO
    // =====================================================================

    // --- identidade do caso (definida no construtor, nunca muda) ---
    IFactCheckHub public hub;                 // Hub que criou este caso
    bytes32 public override contentHash;      // keccak256 da URL canonica (calculado fora da cadeia)
    string public snapshotCid;                // CID IPFS do snapshot do conteudo checado
    address public override author;           // agencia autora (quem submeteu no Hub)
    Config public config;                     // copia da configuracao do Hub no momento da criacao

    // --- ciclo de vida ---
    CaseState public override state;          // comeca em Open (valor 0)

    // --- veredito ---
    Verdict public override originalVerdict;  // veredito publicado pelo autor
    string public reportCid;                  // CID IPFS do relatorio da checagem
    uint64 public publishedAt;                // quando o veredito foi publicado

    // --- contestacao ---
    address public override contestant;       // quem contestou (address(0) = sem contestacao)
    uint256 public stake;                     // caucao depositada pelo contestante (wei)
    string public contestationCid;            // CID IPFS da justificativa da contestacao
    uint64 public reviewDeadline;             // prazo final para o painel formar e votar

    // --- painel e votos ---
    address[] internal _panel;                // revisores, na ordem em que entraram
    mapping(address => bool) public isPanelMember;
    mapping(address => Verdict) internal _votes;  // Verdict.None = ainda nao votou
    mapping(Verdict => uint8) internal _tally;    // votos por veredito
    uint8 public votesCast;                   // total de votos ja registrados

    // --- resultado ---
    Verdict public override finalVerdict;     // veredito final (igual ao original se mantido)
    Outcome public override outcome;          // Upheld / Reverted / Inconclusive

    // --- caucao (padrao pull: cada beneficiario saca o seu) ---
    mapping(address => uint256) public credits;
    bool public stakeSettled;
    bool private _withdrawalInProgress;

    // =====================================================================
    //  EVENTOS (ja declarados: so falta emitir nos lugares certos)
    //  Todos levam "bytes32 indexed contentHash" para a interface consultar o historico
    //  completo de uma alegacao filtrando logs pelo hash do conteudo.
    // =====================================================================

    /// @notice O autor publicou o veredito (abre a janela de contestacao).
    event VerdictPublished(bytes32 indexed contentHash, address indexed agency, Verdict verdict, string reportCid);

    /// @notice Uma agencia contestou o veredito depositando caucao (convoca o painel).
    event VerdictContested(bytes32 indexed contentHash, address indexed contestant, uint256 stake, string justificationCid);

    /// @notice Uma agencia entrou no painel de revisao.
    event PanelJoined(bytes32 indexed contentHash, address indexed reviewer, uint8 panelCount);

    /// @notice Um revisor registrou seu voto.
    event ReviewVoteCast(bytes32 indexed contentHash, address indexed reviewer, Verdict vote);

    /// @notice O caso foi encerrado, com veredito final e resultado (mantido/revertido/inconclusivo).
    event CaseFinalized(bytes32 indexed contentHash, Verdict finalVerdict, Outcome outcome);

    /// @notice A caucao foi distribuida entre os beneficiarios (creditos liberados para saque).
    event StakeSettled(bytes32 indexed contentHash, uint256 amount, Outcome outcome);

    /// @notice Um beneficiario sacou seus creditos.
    event Withdrawn(address indexed account, uint256 amount);

    // =====================================================================
    //  MODIFIERS (cada um deve terminar com "_;" depois das verificacoes)
    // =====================================================================

    /// @notice Restringe a funcao ao FactCheckHub que criou este caso.
    /// @dev require/revert NotHub se msg.sender != address(hub).
    modifier onlyHub() {
        if (msg.sender != address(hub)) revert NotHub();
        _;
    }

    /// @notice Restringe a funcao a agencia autora do caso.
    /// @dev revert NotAuthor se msg.sender != author.
    modifier onlyAuthor() {
        if (msg.sender != author) revert NotAuthor();
        _;
    }

    /// @notice Exige que o chamador seja uma agencia credenciada no Hub.
    /// @dev Chama hub.isAccredited(msg.sender); revert NotAccredited se false.
    modifier onlyAccreditedAgency() {
        if (!hub.isAccredited(msg.sender)) revert NotAccredited();
        _;
    }

    /// @notice Impede o autor do caso de executar a funcao (ex.: contestar o proprio veredito).
    /// @dev revert AuthorNotAllowed se msg.sender == author.
    modifier notAuthor() {
        if (msg.sender == author) revert AuthorNotAllowed();
        _;
    }

    /// @notice Impede quem esta envolvido no caso (autor ou contestante) de entrar no painel.
    /// @dev revert AuthorNotAllowed se msg.sender == author ou msg.sender == contestant.
    modifier notInvolved() {
        if (msg.sender == author || msg.sender == contestant) revert AuthorNotAllowed();
        _;
    }

    /// @notice Exige que o caso esteja em um estado especifico.
    /// @dev revert WrongState(state) se state != expected.
    modifier inState(CaseState expected) {
        if (state != expected) revert WrongState(state);
        _;
    }

    /// @notice Exige que ainda esteja dentro da janela de contestacao.
    /// @dev Valido se block.timestamp < publishedAt + config.contestationWindow;
    ///      senao revert ContestationWindowClosed.
    modifier withinContestationWindow() {
        if (block.timestamp >= uint256(publishedAt) + config.contestationWindow) {
            revert ContestationWindowClosed();
        }
        _;
    }

    /// @notice Exige que o prazo de revisao ainda nao tenha acabado.
    /// @dev Valido se block.timestamp < reviewDeadline; senao revert ReviewDeadlinePassed.
    modifier beforeReviewDeadline() {
        if (block.timestamp >= reviewDeadline) revert ReviewDeadlinePassed();
        _;
    }

    /// @notice Restringe a funcao aos membros do painel de revisao.
    /// @dev revert NotPanelMember se !isPanelMember[msg.sender].
    modifier onlyPanelMember() {
        if (!isPanelMember[msg.sender]) revert NotPanelMember();
        _;
    }

    // =====================================================================
    //  CONSTRUTOR
    // =====================================================================

    /// @notice Chamado SOMENTE pelo FactCheckHub ao criar o caso (new ClaimCase(...)).
    /// @dev Deve guardar hub, contentHash, snapshotCid, author e config (copia da configuracao
    ///      vigente no Hub) e deixar state = CaseState.Open. Nao emite evento: quem emite
    ///      ClaimSubmitted e o Hub. A ASSINATURA E O CONTRATO ENTRE AS DUAS PESSOAS: nao altere.
    constructor(
        address hub_,
        bytes32 contentHash_,
        string memory snapshotCid_,
        address author_,
        Config memory config_
    ) {
        hub = IFactCheckHub(hub_);
        contentHash = contentHash_;
        snapshotCid = snapshotCid_;
        author = author_;
        config = config_;
        state = CaseState.Open;
    }

    // =====================================================================
    //  FLUXO DO CASO (em ordem de ciclo de vida)
    // =====================================================================

    /// @notice A agencia autora publica o veredito e abre a janela de contestacao.
    /// @dev Modifiers: onlyAuthor, onlyAccreditedAgency, inState(CaseState.Open).
    ///      onlyAccreditedAgency: um autor descredenciado no Hub perde o direito de publicar
    ///      (decisao 7 do guia: descredenciar tira a permissao para novas acoes).
    ///      Requisitos: verdict != Verdict.None (InvalidVerdict); reportCid_ nao vazio (EmptyCid).
    ///      Efeitos: grava originalVerdict e reportCid; publishedAt = block.timestamp;
    ///      state = CaseState.Published.
    ///      Evento: VerdictPublished.
    function publishVerdict(Verdict verdict, string calldata reportCid_)
        external
        onlyAuthor
        onlyAccreditedAgency
        inState(CaseState.Open)
    {
        if (verdict == Verdict.None) revert InvalidVerdict();
        if (bytes(reportCid_).length == 0) revert EmptyCid();

        originalVerdict = verdict;
        reportCid = reportCid_;
        publishedAt = uint64(block.timestamp);
        state = CaseState.Published;

        emit VerdictPublished(contentHash, msg.sender, verdict, reportCid_);
    }

    /// @notice Outra agencia credenciada contesta o veredito depositando a caucao (msg.value).
    /// @dev Modifiers: onlyAccreditedAgency, notAuthor, inState(CaseState.Published),
    ///      withinContestationWindow.
    ///      Requisitos: msg.value >= config.minStake (InsufficientStake); justificationCid_ nao vazio.
    ///      Efeitos: contestant = msg.sender; stake = msg.value; contestationCid = justificationCid_;
    ///      reviewDeadline = block.timestamp + config.reviewWindow; state = CaseState.Contested.
    ///      Evento: VerdictContested (a interface usa para convocar o painel).
    function contest(string calldata justificationCid_)
        external
        payable
        onlyAccreditedAgency
        notAuthor
        inState(CaseState.Published)
        withinContestationWindow
    {
        if (msg.value < config.minStake) revert InsufficientStake();
        if (bytes(justificationCid_).length == 0) revert EmptyCid();

        contestant = msg.sender;
        stake = msg.value;
        contestationCid = justificationCid_;
        reviewDeadline = uint64(block.timestamp) + config.reviewWindow;
        state = CaseState.Contested;

        emit VerdictContested(contentHash, msg.sender, msg.value, justificationCid_);
    }

    /// @notice Uma agencia credenciada e nao envolvida se voluntaria para o painel de revisao.
    /// @dev Modifiers: onlyAccreditedAgency, notInvolved, inState(CaseState.Contested),
    ///      beforeReviewDeadline.
    ///      Requisitos: ainda nao esta no painel (AlreadyInPanel); painel nao cheio (PanelIsFull).
    ///      Efeitos: adiciona msg.sender a _panel e marca isPanelMember; se _panel.length ==
    ///      config.panelSize, state = CaseState.InReview (a votacao so abre com o painel completo).
    ///      Evento: PanelJoined.
    function joinPanel()
        external
        onlyAccreditedAgency
        notInvolved
        inState(CaseState.Contested)
        beforeReviewDeadline
    {
        if (isPanelMember[msg.sender]) revert AlreadyInPanel();
        if (_panel.length >= config.panelSize) revert PanelIsFull();

        _panel.push(msg.sender);
        isPanelMember[msg.sender] = true;

        if (_panel.length == config.panelSize) {
            state = CaseState.InReview;
        }

        emit PanelJoined(contentHash, msg.sender, uint8(_panel.length));
    }

    /// @notice Um membro do painel vota em um dos cinco vereditos.
    /// @dev Modifiers: onlyPanelMember, onlyAccreditedAgency, inState(CaseState.InReview),
    ///      beforeReviewDeadline.
    ///      onlyAccreditedAgency: um revisor descredenciado depois de entrar no painel nao vota mais.
    ///      Requisitos: vote != Verdict.None (InvalidVerdict); membro ainda nao votou (AlreadyVoted).
    ///      Efeitos: _votes[msg.sender] = vote; _tally[vote] += 1; votesCast += 1.
    ///      Evento: ReviewVoteCast.
    function castVote(Verdict vote)
        external
        onlyPanelMember
        onlyAccreditedAgency
        inState(CaseState.InReview)
        beforeReviewDeadline
    {
        if (vote == Verdict.None) revert InvalidVerdict();
        if (_votes[msg.sender] != Verdict.None) revert AlreadyVoted();

        _votes[msg.sender] = vote;
        _tally[vote] += 1;
        votesCast += 1;

        emit ReviewVoteCast(contentHash, msg.sender, vote);
    }

    /// @notice Informa se o caso ja pode ser finalizado (usado pelo Hub antes de chamar finalize()).
    /// @dev Retorna true quando:
    ///      (a) state == Published e block.timestamp >= publishedAt + config.contestationWindow
    ///          (janela de contestacao acabou sem contestacao); OU
    ///      (b) state e Contested ou InReview e (block.timestamp >= reviewDeadline OU
    ///          votesCast == config.panelSize em InReview).
    ///      Retorna false em Open e SEMPRE false em Finalized (impede finalizar duas vezes).
    ///      A regra fica em _canFinalize para que finalize() a use sem chamada externa.
    function canFinalize() external view override returns (bool ready) {
        return _canFinalize();
    }

    /// @dev Regras de canFinalize (ver acima). Interna para ser reutilizada por finalize().
    function _canFinalize() internal view returns (bool) {
        if (state == CaseState.Published) {
            return block.timestamp >= uint256(publishedAt) + config.contestationWindow;
        }

        if (state == CaseState.Contested || state == CaseState.InReview) {
            return block.timestamp >= reviewDeadline
                || (state == CaseState.InReview && votesCast == config.panelSize);
        }

        return false;
    }

    /// @notice Encerra o caso: apura o resultado, define o veredito final e muda para Finalized.
    /// @dev Modifier: onlyHub. Requisito: canFinalize() == true (CannotFinalizeYet).
    ///      Regras de apuracao (ver tambem _tallyWinner):
    ///      1) sem contestante: finalVerdict = originalVerdict; outcome = Upheld.
    ///      2) com contestante e votesCast < config.minVotes: finalVerdict = originalVerdict;
    ///         outcome = Inconclusive.
    ///      3) com quorum: vencedor = veredito com MAIS votos (maioria simples estrita).
    ///         - empate no primeiro lugar: finalVerdict = originalVerdict; outcome = Inconclusive.
    ///         - vencedor == originalVerdict: outcome = Upheld.
    ///         - vencedor != originalVerdict: finalVerdict = vencedor; outcome = Reverted.
    ///      Efeitos: grava finalVerdict e outcome; state = CaseState.Finalized.
    ///      Evento: CaseFinalized. NAO move ETH (isso e do settleStake).
    function finalize() external override onlyHub {
        if (!_canFinalize()) revert CannotFinalizeYet();

        if (contestant == address(0)) {
            finalVerdict = originalVerdict;
            outcome = Outcome.Upheld;
        } else if (votesCast < config.minVotes) {
            finalVerdict = originalVerdict;
            outcome = Outcome.Inconclusive;
        } else {
            (Verdict winner, bool tie) = _tallyWinner();

            if (tie) {
                finalVerdict = originalVerdict;
                outcome = Outcome.Inconclusive;
            } else if (winner == originalVerdict) {
                finalVerdict = originalVerdict;
                outcome = Outcome.Upheld;
            } else {
                finalVerdict = winner;
                outcome = Outcome.Reverted;
            }
        }

        state = CaseState.Finalized;
        emit CaseFinalized(contentHash, finalVerdict, outcome);
    }

    /// @notice Distribui a caucao entre os beneficiarios, gerando creditos para saque.
    /// @dev Modifiers: onlyHub, inState(CaseState.Finalized). Requisito: !stakeSettled (AlreadySettled).
    ///      Sem contestante ou stake == 0: apenas marca stakeSettled = true.
    ///      Reverted ou Inconclusive: credits[contestant] += stake (caucao devolvida).
    ///      Upheld COM contestacao (contestacao rejeitada): a caucao e perdida e dividida em partes
    ///      iguais entre os revisores que votaram no finalVerdict; o resto da divisao inteira vai
    ///      para o primeiro desses revisores. Nenhum ETH sai do contrato aqui (padrao pull).
    ///      Efeitos: stakeSettled = true. Evento: StakeSettled.
    function settleStake() external override onlyHub inState(CaseState.Finalized) {
        if (stakeSettled) revert AlreadySettled();

        stakeSettled = true;

        if (contestant != address(0) && stake != 0) {
            if (outcome == Outcome.Reverted || outcome == Outcome.Inconclusive) {
                credits[contestant] += stake;
            } else if (outcome == Outcome.Upheld) {
                uint256 winningVotes;
                for (uint256 i = 0; i < _panel.length; i++) {
                    if (_votes[_panel[i]] == finalVerdict) {
                        winningVotes++;
                    }
                }

                uint256 reviewerShare = stake / winningVotes;
                uint256 remainder = stake % winningVotes;
                bool firstWinner = true;

                for (uint256 i = 0; i < _panel.length; i++) {
                    address reviewer = _panel[i];
                    if (_votes[reviewer] == finalVerdict) {
                        credits[reviewer] += reviewerShare;
                        if (firstWinner) {
                            credits[reviewer] += remainder;
                            firstWinner = false;
                        }
                    }
                }
            }
        }

        emit StakeSettled(contentHash, stake, outcome);
    }

    /// @notice Saca os creditos do chamador (reembolso de caucao ou recompensa de revisor).
    /// @dev Sem modifier de acesso: qualquer endereco saca o que tem em credits.
    ///      Requisito: credits[msg.sender] > 0 (NothingToWithdraw).
    ///      Siga checks-effects-interactions: zere credits[msg.sender] ANTES de enviar o ETH
    ///      (call de baixo nivel; revert TransferFailed se falhar). Considere um guarda de
    ///      reentrancia simples (flag booleana) por seguranca.
    ///      Evento: Withdrawn.
    function withdraw() external {
        if (_withdrawalInProgress) revert ReentrantWithdrawal();

        uint256 amount = credits[msg.sender];
        if (amount == 0) revert NothingToWithdraw();

        credits[msg.sender] = 0;
        _withdrawalInProgress = true;

        (bool success,) = payable(msg.sender).call{value: amount}("");
        if (!success) revert TransferFailed();

        _withdrawalInProgress = false;
        emit Withdrawn(msg.sender, amount);
    }

    // =====================================================================
    //  LEITURAS (a interface e o Hub usam)
    // =====================================================================

    /// @notice Lista os enderecos do painel de revisao, na ordem de entrada.
    /// @dev Retorna a copia de _panel.
    function getPanel() external view override returns (address[] memory panel) {
        return _panel;
    }

    /// @notice Voto de um revisor (Verdict.None se ainda nao votou ou nao e do painel).
    /// @dev Retorna _votes[reviewer].
    function voteOf(address reviewer) external view override returns (Verdict vote) {
        return _votes[reviewer];
    }

    /// @notice Resumo completo do caso em uma unica chamada (evita varias leituras na interface).
    /// @dev Preencha a struct CaseSummary com os dados do estado. claimCase = address(this);
    ///      contestationEndsAt = publishedAt + config.contestationWindow (0 se publishedAt == 0);
    ///      panelCount = _panel.length.
    function getSummary() external view override returns (CaseSummary memory summary) {
        summary = CaseSummary({
            claimCase: address(this),
            contentHash: contentHash,
            author: author,
            state: state,
            originalVerdict: originalVerdict,
            finalVerdict: finalVerdict,
            outcome: outcome,
            contestant: contestant,
            stake: stake,
            publishedAt: publishedAt,
            contestationEndsAt: publishedAt == 0 ? 0 : publishedAt + config.contestationWindow,
            reviewDeadline: reviewDeadline,
            panelCount: uint8(_panel.length),
            votesCast: votesCast,
            snapshotCid: snapshotCid,
            reportCid: reportCid,
            contestationCid: contestationCid
        });
    }

    // =====================================================================
    //  FUNCAO INTERNA AUXILIAR
    // =====================================================================

    /// @dev Percorre _tally dos vereditos 1 a 5 e devolve o de maior contagem. tie = true se mais
    ///      de um veredito empata na maior contagem (nesse caso winner nao deve ser usado).
    ///      Usada por finalize().
    function _tallyWinner() internal view returns (Verdict winner, bool tie) {
        uint8 highestVotes;

        for (uint8 i = uint8(Verdict.True); i <= uint8(Verdict.Unsupported); i++) {
            Verdict verdict = Verdict(i);
            uint8 voteCount = _tally[verdict];

            if (voteCount > highestVotes) {
                highestVotes = voteCount;
                winner = verdict;
                tie = false;
            } else if (voteCount != 0 && voteCount == highestVotes) {
                tie = true;
            }
        }
    }
}

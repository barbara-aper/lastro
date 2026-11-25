// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/*
 * Lastro - tipos compartilhados entre o FactCheckHub (Pessoa A) e o ClaimCase (Pessoa B).
 *
 * ARQUIVO CONGELADO: ja esta completo e nao tem logica a implementar.
 * Qualquer mudanca aqui afeta os dois contratos, entao so altere depois de combinar com a dupla.
 */

// Veredito de uma checagem. None (0) e o valor vazio: NUNCA e um veredito ou voto valido.
enum Verdict {
    None,         // 0 - vazio / ainda nao definido
    True,         // 1 - verdadeiro
    False,        // 2 - falso
    Misleading,   // 3 - enganoso
    OutOfContext, // 4 - fora de contexto
    Unsupported   // 5 - insustentavel
}

// Ciclo de vida de um ClaimCase (aberto -> publicado -> contestado -> em revisao -> finalizado).
enum CaseState {
    Open,      // 0 - alegacao registrada, aguardando o veredito do autor
    Published, // 1 - veredito publicado, janela de contestacao correndo
    Contested, // 2 - contestado, painel de revisao sendo formado
    InReview,  // 3 - painel completo, votacao em andamento
    Finalized  // 4 - encerrado (resultado e reputacao definidos)
}

// Resultado final de um caso.
enum Outcome {
    None,         // 0 - caso ainda nao finalizado
    Upheld,       // 1 - veredito mantido (sem contestacao, ou contestacao rejeitada pelo painel)
    Reverted,     // 2 - veredito revertido pelo painel (o veredito final e outro)
    Inconclusive  // 3 - painel sem quorum ou empatado: veredito original permanece, caucao devolvida
}

// Parametros do protocolo. O Hub guarda a configuracao vigente e cada ClaimCase recebe uma COPIA
// no momento da criacao (mudar a configuracao depois nao afeta casos ja existentes).
struct Config {
    uint64 contestationWindow; // segundos para contestar a partir da publicacao do veredito
    uint64 reviewWindow;       // segundos para o painel se formar e votar, a partir da contestacao
    uint256 minStake;          // caucao minima (em wei) exigida de quem contesta
    uint8 panelSize;           // numero de agencias revisoras do painel
    uint8 minVotes;            // quorum minimo de votos para o painel decidir (<= panelSize)
}

// Registro on-chain de uma agencia (guardado no Hub).
struct AgencyInfo {
    bool accredited;            // credenciada agora? (descredenciar nao apaga o historico)
    uint64 accreditedAt;        // timestamp do primeiro credenciamento (0 = nunca credenciada)
    int256 reputation;          // pontuacao atual (pode ficar negativa)
    uint32 verdictsPublished;   // casos finalizados em que a agencia foi autora
    uint32 verdictsUpheld;      // ... cujo veredito foi mantido
    uint32 verdictsReverted;    // ... cujo veredito foi revertido
    uint32 reviewsDone;         // vezes em que votou como revisora em um caso finalizado
    uint32 reviewsWithMajority; // ... em que votou no veredito vencedor
}

// Resumo de um caso, para a interface ler tudo em uma unica chamada (ClaimCase.getSummary).
struct CaseSummary {
    address claimCase;
    bytes32 contentHash;
    address author;
    CaseState state;
    Verdict originalVerdict;
    Verdict finalVerdict;
    Outcome outcome;
    address contestant;
    uint256 stake;
    uint64 publishedAt;
    uint64 contestationEndsAt; // publishedAt + contestationWindow (0 se ainda nao publicado)
    uint64 reviewDeadline;     // 0 se nao houve contestacao
    uint8 panelCount;          // agencias que ja entraram no painel
    uint8 votesCast;           // votos ja registrados
    string snapshotCid;        // CID no IPFS do snapshot do conteudo checado
    string reportCid;          // CID no IPFS do relatorio da checagem
    string contestationCid;    // CID no IPFS da justificativa da contestacao
}

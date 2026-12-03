// Rotulos dos enums de contracts/Types.sol, na mesma ordem. Ficam fora de chain.js para que os
// modulos puros (ex.: claim-review.js) rodem nos testes do Node sem importar ABIs e JSON.
export const VERDICTS = ["—", "Verdadeiro", "Falso", "Enganoso", "Fora de contexto", "Insustentável"];
export const STATES = ["Aberto", "Publicado", "Contestado", "Em revisão", "Finalizado"];
export const OUTCOMES = ["—", "Mantido", "Revertido", "Inconclusivo"];

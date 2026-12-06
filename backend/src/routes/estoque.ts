// Rotas da secretária para o estoque de medicamentos e a avaliação das reservas (H11)
// Todas exigem PostgreSQL e login da secretaria
import { Router, type Request } from 'express';
import { banco } from '../database.js';
import { exigirSessao } from './sessao.js';
import { ErroHttp } from '../erros.js';
import {
  atualizarEstoqueNoBanco,
  cadastrarMedicamentoNoBanco,
  decidirReservaNoBanco,
  estoqueNoBanco,
  receitaDaReservaNoBanco,
  reservasGerenciamentoNoBanco,
} from '../services/estoque-postgres.js';
import { tipoDaReceita } from '../upload.js';
import { texto } from '../validacoes.js';
import type {
  AtualizacaoEstoque,
  DadosCadastroMedicamento,
  DecisaoReserva,
  StatusReserva,
} from '@shared/agenda';

const router = Router();

const STATUS_VALIDOS: StatusReserva[] = ['Pendente', 'Confirmada', 'Recusada'];
const MAIOR_INTEIRO = 2147483647; // limite do INTEGER do PostgreSQL

router.use(['/gerenciamento/estoque', '/gerenciamento/medicamentos', '/gerenciamento/reservas'], (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

// Sem banco não há como identificar a secretária, então essas rotas não funcionam no modo de teste
async function secretaria(req: Request): Promise<number> {
  if (!banco) throw new ErroHttp(503, 'O estoque precisa do banco de dados.');
  return exigirSessao(req, 'secretario');
}

function cnpjValido(valor: unknown): valor is string {
  return typeof valor === 'string' && /^\d{14}$/.test(valor);
}

function quantidadeValida(valor: unknown): valor is number {
  return Number.isInteger(valor) && (valor as number) >= 0 && (valor as number) <= MAIOR_INTEIRO;
}

function lerNumero(valor: string, rotulo: string): number {
  const numero = Number(valor);
  if (!Number.isInteger(numero) || numero <= 0 || numero > MAIOR_INTEIRO) {
    throw new ErroHttp(400, `${rotulo} inválido.`);
  }
  return numero;
}

function lerCadastro(corpo: unknown): DadosCadastroMedicamento {
  const { Nome, Dosagem, ExigeReceita, Clinica, Quantidade } = (corpo ?? {}) as Record<string, unknown>;
  const nome = texto(Nome);
  const cnpj = (Clinica as { CNPJ?: unknown } | undefined)?.CNPJ;

  if (!nome || nome.length > 100) throw new ErroHttp(400, 'Informe o nome do medicamento (até 100 caracteres).');
  // Dosagem é NUMERIC(10, 2): positiva, até duas casas decimais
  if (typeof Dosagem !== 'number' || !(Dosagem > 0) || Dosagem >= 1e8 ||
      Math.abs(Dosagem * 100 - Math.round(Dosagem * 100)) > 1e-6) {
    throw new ErroHttp(400, 'Informe a dosagem em mg (número positivo, até duas casas decimais).');
  }
  if (typeof ExigeReceita !== 'boolean') throw new ErroHttp(400, 'Informe se o medicamento exige receita.');
  if (!cnpjValido(cnpj)) throw new ErroHttp(400, 'Informe a clínica (CNPJ com 14 números).');
  if (!quantidadeValida(Quantidade)) throw new ErroHttp(400, 'Informe a quantidade em estoque (número inteiro, zero ou mais).');

  return { Nome: nome, Dosagem, ExigeReceita, Clinica: { CNPJ: cnpj }, Quantidade };
}

function lerAtualizacao(corpo: unknown): AtualizacaoEstoque {
  const { Clinica, Medicamento, Quantidade } = (corpo ?? {}) as Record<string, unknown>;
  const cnpj = (Clinica as { CNPJ?: unknown } | undefined)?.CNPJ;
  const codigo = (Medicamento as { Código?: unknown } | undefined)?.Código;

  if (!cnpjValido(cnpj) || !Number.isInteger(codigo) || (codigo as number) <= 0) {
    throw new ErroHttp(400, 'Informe Clinica.CNPJ (14 números) e Medicamento.Código.');
  }
  if (!quantidadeValida(Quantidade)) throw new ErroHttp(400, 'Informe a quantidade em estoque (número inteiro, zero ou mais).');
  return { Clinica: { CNPJ: cnpj }, Medicamento: { Código: codigo as number }, Quantidade };
}

function lerDecisao(corpo: unknown): DecisaoReserva {
  const { Status, Justificativa } = (corpo ?? {}) as Record<string, unknown>;
  if (Status === 'Confirmada') return { Status };
  if (Status === 'Recusada') {
    const justificativa = texto(Justificativa);
    if (!justificativa) throw new ErroHttp(400, 'Informe a justificativa da recusa.');
    return { Status, Justificativa: justificativa };
  }
  throw new ErroHttp(400, 'Informe o Status (Confirmada ou Recusada).');
}

// GET /gerenciamento/estoque?CNPJ=: todo o estoque, inclusive itens zerados
router.get('/gerenciamento/estoque', async (req, res) => {
  await secretaria(req);
  const { CNPJ } = req.query;
  if (CNPJ !== undefined && CNPJ !== '' && !cnpjValido(CNPJ)) throw new ErroHttp(400, 'CNPJ inválido.');
  res.json(await estoqueNoBanco(CNPJ ? (CNPJ as string) : undefined));
});

// PATCH /gerenciamento/estoque: define a quantidade de um medicamento numa clínica
// Corpo: { "Clinica": { "CNPJ": "..." }, "Medicamento": { "Código": 1 }, "Quantidade": 20 }
router.patch('/gerenciamento/estoque', async (req, res) => {
  await secretaria(req);
  res.json(await atualizarEstoqueNoBanco(lerAtualizacao(req.body)));
});

// POST /gerenciamento/medicamentos: cadastra um medicamento no estoque de uma clínica
// Corpo: { "Nome", "Dosagem" (mg), "ExigeReceita", "Clinica": { "CNPJ" }, "Quantidade" }
router.post('/gerenciamento/medicamentos', async (req, res) => {
  await secretaria(req);
  res.status(201).json(await cadastrarMedicamentoNoBanco(lerCadastro(req.body)));
});

// GET /gerenciamento/reservas?Status=: reservas de todos os pacientes, com o nome de cada um
router.get('/gerenciamento/reservas', async (req, res) => {
  await secretaria(req);
  const { Status } = req.query;
  if (Status === undefined || Status === '') {
    res.json(await reservasGerenciamentoNoBanco());
    return;
  }
  if (!STATUS_VALIDOS.includes(Status as StatusReserva)) {
    throw new ErroHttp(400, 'Status inválido. Use Pendente, Confirmada ou Recusada.');
  }
  res.json(await reservasGerenciamentoNoBanco(Status as StatusReserva));
});

// GET /gerenciamento/reservas/:numero/receita: abre a receita anexada no navegador
router.get('/gerenciamento/reservas/:numero/receita', async (req, res) => {
  await secretaria(req);
  const arquivo = await receitaDaReservaNoBanco(lerNumero(req.params.numero, 'Número da reserva'));
  const tipo = tipoDaReceita(arquivo);
  // Receitas antigas, enviadas antes da conferência do conteúdo, só podem ser baixadas
  res.set({
    'Content-Type': tipo ?? 'application/octet-stream',
    'Content-Disposition': `${tipo ? 'inline' : 'attachment'}; filename="receita-${req.params.numero}"`,
    'X-Content-Type-Options': 'nosniff',
  });
  res.send(arquivo);
});

// PATCH /gerenciamento/reservas/:numero: aprova (baixa no estoque) ou recusa com justificativa
// Corpo: { "Status": "Confirmada" } ou { "Status": "Recusada", "Justificativa": "..." }
router.patch('/gerenciamento/reservas/:numero', async (req, res) => {
  const secretario = await secretaria(req);
  const numero = lerNumero(req.params.numero, 'Número da reserva');
  res.json(await decidirReservaNoBanco(numero, lerDecisao(req.body), secretario));
});

export default router;

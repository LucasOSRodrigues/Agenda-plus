// Rotas das solicitações de agendamento: as do paciente logado e as do gerenciamento da secretária
import { Router } from 'express';
import { banco } from '../database.js';
import { exigirSessao } from './sessao.js';
import {
  cancelarNoBanco, decidirNoBanco, solicitacoesDoPacienteNoBanco,
  solicitacoesGerenciamentoNoBanco, solicitarNoBanco,
} from '../services/agendamentos-postgres.js';
import { ErroHttp } from '../erros.js';
import {
  JUSTIFICATIVA_HORARIO_PREENCHIDO,
  cancelarSolicitacao,
  confirmarOuRecusarSolicitacao,
  listarChavesSolicitadas,
  listarSolicitacoesDoPaciente,
  listarSolicitacoesGerenciamento,
  solicitarAgendamento,
} from '../services/solicitacoes.js';
import { texto } from '../validacoes.js';
import type { ChaveHorario, DecisaoSolicitacao, StatusSolicitacao } from '@shared/agenda';

const router = Router();

router.use(['/solicitacoes', '/gerenciamento/solicitacoes'], (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

const FORMATO_DATA = /^\d{4}-\d{2}-\d{2}$/;
const FORMATO_HORA = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

// Confere se o corpo da requisição identifica um horário (Médico + Data + HoraInicio)
function lerChaveHorario(corpo: unknown): ChaveHorario {
  const { Médico, Data, HoraInicio } = (corpo ?? {}) as Record<string, unknown>;
  const codigoMedico = (Médico as { Código?: unknown } | undefined)?.Código;

  if (
    !Number.isInteger(codigoMedico) ||
    typeof Data !== 'string' ||
    !FORMATO_DATA.test(Data) ||
    typeof HoraInicio !== 'string' ||
    !FORMATO_HORA.test(HoraInicio)
  ) {
    throw new ErroHttp(
      400,
      'Informe o horário: Médico.Código (número), Data (AAAA-MM-DD) e HoraInicio (HH:MM).',
    );
  }

  return { Médico: { Código: codigoMedico as number }, Data, HoraInicio };
}

const STATUS_VALIDOS: StatusSolicitacao[] = ['Pendente', 'Confirmada', 'Recusada'];

// Código da solicitação que vem na URL (/:codigo)
function lerCodigo(valor: string): number {
  const codigo = Number(valor);
  if (!Number.isInteger(codigo)) {
    throw new ErroHttp(400, 'Código da solicitação inválido.');
  }
  return codigo;
}

// Confere a decisão da secretária: confirmar, ou recusar com justificativa
function lerDecisao(corpo: unknown): DecisaoSolicitacao {
  const { Status, Justificativa } = (corpo ?? {}) as Record<string, unknown>;

  if (Status === 'Confirmada') {
    return { Status };
  }
  if (Status === 'Recusada') {
    const justificativa = texto(Justificativa);
    if (justificativa === '') {
      throw new ErroHttp(400, 'Informe a justificativa da recusa.');
    }
    return { Status, Justificativa: justificativa };
  }
  throw new ErroHttp(400, 'Informe o Status (Confirmada ou Recusada).');
}

// GET /solicitacoes: solicitações do paciente, com Médico, Clinica e HoraFim
router.get('/solicitacoes', async (req, res) => {
  if (banco) return res.json(await solicitacoesDoPacienteNoBanco(await exigirSessao(req, 'paciente')));
  res.json(await listarSolicitacoesDoPaciente());
});

// GET /solicitacoes/chaves: chaves ("Médico-Data-HoraInicio") dos horários já solicitados
router.get('/solicitacoes/chaves', async (req, res) => {
  if (banco) {
    const solicitacoes = await solicitacoesDoPacienteNoBanco(await exigirSessao(req, 'paciente'));
    return res.json(solicitacoes.filter((s) => s.Status !== 'Recusada')
      .map((s) => `${s.Médico.Código}-${s.Data}-${s.HoraInicio}`));
  }
  res.json(await listarChavesSolicitadas());
});

// POST /solicitacoes: cria uma solicitação pendente
// Corpo: { "Médico": { "Código": 1 }, "Data": "AAAA-MM-DD", "HoraInicio": "HH:MM" }
router.post('/solicitacoes', async (req, res) => {
  const horario = lerChaveHorario(req.body);
  const nova = await (banco
    ? solicitarNoBanco(horario, await exigirSessao(req, 'paciente'))
    : solicitarAgendamento(horario));
  res.status(201).json(nova);
});

// DELETE /solicitacoes/:codigo: cancela uma solicitação pendente
router.delete('/solicitacoes/:codigo', async (req, res) => {
  const codigo = lerCodigo(req.params.codigo);
  if (banco) await cancelarNoBanco(codigo, await exigirSessao(req, 'paciente'));
  else await cancelarSolicitacao(codigo);
  res.status(204).end();
});

// GET /gerenciamento/solicitacoes?Status=Pendente
// Solicitações de todos os pacientes para a secretária. Sem Status, devolve todas
router.get('/gerenciamento/solicitacoes', async (req, res) => {
  if (banco) await exigirSessao(req, 'secretario');
  const listar = banco ? solicitacoesGerenciamentoNoBanco : listarSolicitacoesGerenciamento;
  const { Status } = req.query;
  if (Status === undefined || Status === '') {
    res.json(await listar());
    return;
  }
  if (!STATUS_VALIDOS.includes(Status as StatusSolicitacao)) {
    throw new ErroHttp(400, 'Status inválido. Use Pendente, Confirmada ou Recusada.');
  }
  res.json(await listar(Status as StatusSolicitacao));
});

// PATCH /gerenciamento/solicitacoes/:codigo: a secretária confirma ou recusa uma solicitação pendente
// Corpo: { "Status": "Confirmada" } ou { "Status": "Recusada", "Justificativa": "..." }
router.patch('/gerenciamento/solicitacoes/:codigo', async (req, res) => {
  const codigo = lerCodigo(req.params.codigo);
  const decisao = lerDecisao(req.body);
  if (banco) {
    const secretario = await exigirSessao(req, 'secretario');
    return res.json(await decidirNoBanco(codigo, decisao, secretario, JUSTIFICATIVA_HORARIO_PREENCHIDO));
  }
  res.json(await confirmarOuRecusarSolicitacao(codigo, decisao));
});

export default router;

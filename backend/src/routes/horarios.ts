// Rotas de consulta de horários e das opções dos filtros
import { Router } from 'express';
import { banco } from '../database.js';
import { exigirSessao } from './sessao.js';
import {
  alterarHorarioNoBanco, cadastrarHorarioNoBanco, clinicasNoBanco,
  especialidadesNoBanco, horariosNoBanco, medicosNoBanco,
} from '../services/agendamentos-postgres.js';
import { ErroHttp } from '../erros.js';
import {
  alterarStatusHorario,
  buscarHorariosDisponiveis,
  cadastrarHorario,
  listarClinicas,
  listarEspecialidades,
  listarHorariosGerenciamento,
  listarMedicos,
} from '../services/horarios.js';
import type { AlteracaoStatusHorario, DadosCadastroHorario } from '@shared/agenda';

const router = Router();

const FORMATO_DATA = /^\d{4}-\d{2}-\d{2}$/;
const FORMATO_HORA = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

// Parâmetro de query como texto; repetido ou ausente conta como "não filtra"
function textoDaQuery(valor: unknown): string | undefined {
  return typeof valor === 'string' && valor !== '' ? valor : undefined;
}

// Confere os dados necessários para cadastrar um horário
function lerDadosCadastro(corpo: unknown): DadosCadastroHorario {
  const { Médico, Clinica, Data, HoraInicio, HoraFim } = (corpo ?? {}) as Record<
    string,
    unknown
  >;
  const codigoMedico = (Médico as { Código?: unknown } | undefined)?.Código;
  const cnpjClinica = (Clinica as { CNPJ?: unknown } | undefined)?.CNPJ;

  if (
    !Number.isInteger(codigoMedico) ||
    typeof cnpjClinica !== 'string' ||
    cnpjClinica === '' ||
    typeof Data !== 'string' ||
    !FORMATO_DATA.test(Data) ||
    typeof HoraInicio !== 'string' ||
    !FORMATO_HORA.test(HoraInicio) ||
    typeof HoraFim !== 'string' ||
    !FORMATO_HORA.test(HoraFim)
  ) {
    throw new ErroHttp(
      400,
      'Informe Médico.Código (número), Clinica.CNPJ, Data (AAAA-MM-DD), HoraInicio e HoraFim (HH:MM).',
    );
  }

  return {
    Médico: { Código: codigoMedico as number },
    Clinica: { CNPJ: cnpjClinica },
    Data,
    HoraInicio,
    HoraFim,
  };
}

// Confere a chave do horário e o novo status informado pela secretária
function lerAlteracaoStatus(corpo: unknown): AlteracaoStatusHorario {
  const { Médico, Data, HoraInicio, Status } = (corpo ?? {}) as Record<string, unknown>;
  const codigoMedico = (Médico as { Código?: unknown } | undefined)?.Código;

  if (
    !Number.isInteger(codigoMedico) ||
    typeof Data !== 'string' ||
    !FORMATO_DATA.test(Data) ||
    typeof HoraInicio !== 'string' ||
    !FORMATO_HORA.test(HoraInicio) ||
    (Status !== 'Liberado' && Status !== 'Bloqueado')
  ) {
    throw new ErroHttp(
      400,
      'Informe Médico.Código (número), Data (AAAA-MM-DD), HoraInicio (HH:MM) e Status (Liberado ou Bloqueado).',
    );
  }

  return {
    Médico: { Código: codigoMedico as number },
    Data,
    HoraInicio,
    Status,
  };
}

// GET /gerenciamento/horarios: todos os horários para o gerenciamento da secretária
router.get('/gerenciamento/horarios', async (req, res) => {
  if (banco) await exigirSessao(req, 'secretario');
  res.json(await (banco ? horariosNoBanco() : listarHorariosGerenciamento()));
});

// POST /gerenciamento/horarios: cadastra um horário inicialmente bloqueado
router.post('/gerenciamento/horarios', async (req, res) => {
  if (banco) await exigirSessao(req, 'secretario');
  const dados = lerDadosCadastro(req.body);
  const novo = await (banco ? cadastrarHorarioNoBanco(dados) : cadastrarHorario(dados));
  res.status(201).json(novo);
});

// PATCH /gerenciamento/horarios/status: libera ou bloqueia um horário existente
router.patch('/gerenciamento/horarios/status', async (req, res) => {
  if (banco) await exigirSessao(req, 'secretario');
  const dados = lerAlteracaoStatus(req.body);
  res.json(await (banco ? alterarHorarioNoBanco(dados) : alterarStatusHorario(dados)));
});

// GET /horarios?CNPJ=...&Especialidade=...&Data=AAAA-MM-DD
// Horários disponíveis, com Médico e Clinica completos. Todos os filtros são opcionais
router.get('/horarios', async (req, res) => {
  const horarios = await (banco ? horariosNoBanco : buscarHorariosDisponiveis)({
    CNPJ: textoDaQuery(req.query.CNPJ),
    Especialidade: textoDaQuery(req.query.Especialidade),
    Data: textoDaQuery(req.query.Data),
  });
  res.json(horarios);
});

// GET /clinicas: opções do filtro de clínica
router.get('/clinicas', async (_req, res) => {
  res.json(await (banco ? clinicasNoBanco() : listarClinicas()));
});

// GET /medicos: opções do campo de médico no cadastro de horários
router.get('/medicos', async (_req, res) => {
  res.json(await (banco ? medicosNoBanco() : listarMedicos()));
});

// GET /especialidades: opções do filtro de especialidade
router.get('/especialidades', async (_req, res) => {
  res.json(await (banco ? especialidadesNoBanco() : listarEspecialidades()));
});

export default router;

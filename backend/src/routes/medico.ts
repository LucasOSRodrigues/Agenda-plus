// Rotas do portal do médico: agenda de atendimentos (H12) e dados básicos do paciente (H13)
// Todas exigem PostgreSQL e login de médico
import { Router, type Request } from 'express';
import { banco } from '../database.js';
import { exigirSessao } from './sessao.js';
import { ErroHttp } from '../erros.js';
import { agendaDoMedicoNoBanco, pacienteDoMedicoNoBanco } from '../services/medico-postgres.js';

const router = Router();

router.use('/medico', (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

// Data de calendário de verdade no formato AAAA-MM-DD (2026-02-30 não vale)
function dataValida(data: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return false;
  const d = new Date(`${data}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === data;
}

async function medico(req: Request): Promise<number> {
  if (!banco) throw new ErroHttp(503, 'O portal do médico precisa do banco de dados.');
  return exigirSessao(req, 'medico');
}

// GET /medico/agenda?Data=AAAA-MM-DD: atendimentos confirmados do médico logado
// Sem Data, devolve os de hoje em diante
router.get('/medico/agenda', async (req, res) => {
  const codigo = await medico(req);
  const { Data } = req.query;
  if (Data !== undefined && Data !== '' && (typeof Data !== 'string' || !dataValida(Data))) {
    throw new ErroHttp(400, 'Data inválida. Use AAAA-MM-DD.');
  }
  res.json(await agendaDoMedicoNoBanco(codigo, Data ? (Data as string) : undefined));
});

// GET /medico/pacientes/:codigo: dados básicos de um paciente com atendimento confirmado com o médico
router.get('/medico/pacientes/:codigo', async (req, res) => {
  const codigo = await medico(req);
  const paciente = Number(req.params.codigo);
  if (!Number.isInteger(paciente) || paciente <= 0 || paciente > 2147483647) {
    throw new ErroHttp(400, 'Código do paciente inválido.');
  }
  res.json(await pacienteDoMedicoNoBanco(codigo, paciente));
});

export default router;

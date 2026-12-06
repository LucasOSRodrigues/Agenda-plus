// Agenda do médico (H12) e dados básicos dos pacientes agendados com ele (H13)
import { banco } from '../database.js';
import { ErroHttp } from '../erros.js';
import type { AtendimentoAgenda, DadosBasicosPaciente } from '@shared/agenda';

function conexao() {
  if (!banco) throw new ErroHttp(503, 'Banco de dados indisponível.');
  return banco;
}

const hoje = "(now() AT TIME ZONE 'America/Sao_Paulo')::date";

// Atendimentos confirmados do médico. Com data, só os daquele dia;
// sem data, os de hoje em diante
export async function agendaDoMedicoNoBanco(medico: number, data?: string): Promise<AtendimentoAgenda[]> {
  const { rows } = await conexao().query<{ dados: AtendimentoAgenda }>(
    `SELECT jsonb_set(dados, '{Paciente,Nome}', to_jsonb(nomepaciente)) AS dados
     FROM web_solicitacao
     WHERE codmedicohorario = $1 AND status = 'Aprovado'
       AND (CASE WHEN $2::date IS NULL THEN datahorario >= ${hoje} ELSE datahorario = $2::date END)
     ORDER BY datahorario, horainiciohorario`,
    [medico, data ?? null],
  );
  return rows.map(({ dados }) => dados);
}

// O médico só vê os dados de quem tem atendimento confirmado com ele.
// Para os outros, a resposta é "não encontrado", sem dizer se o paciente existe
export async function pacienteDoMedicoNoBanco(medico: number, paciente: number): Promise<DadosBasicosPaciente> {
  const { rows: [dados] } = await conexao().query<DadosBasicosPaciente>(
    `SELECT u.codigo AS "Código", u.nome AS "Nome",
            to_char(u.datanascimento, 'YYYY-MM-DD') AS "DataNascimento",
            u.telefone AS "Telefone", u.email AS "E-mail", p.numcartaonacionalsaude AS "CNS"
     FROM paciente p JOIN usuario u ON u.codigo = p.codigo
     WHERE p.codigo = $2 AND EXISTS (
       SELECT 1 FROM solicitacao_agendamento s
       WHERE s.codpaciente = p.codigo AND s.codmedicohorario = $1 AND s.status = 'Aprovado'
     )`,
    [medico, paciente],
  );
  if (!dados) throw new ErroHttp(404, 'Paciente não encontrado na sua agenda.');
  return dados;
}

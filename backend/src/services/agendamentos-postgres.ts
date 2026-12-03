import type { PoolClient } from 'pg';
import { banco, transacao } from '../database.js';
import { ErroHttp } from '../erros.js';
import type {
  AlteracaoStatusHorario, ChaveHorario, Clinica, DadosCadastroHorario,
  DecisaoSolicitacao, FiltrosHorarios, HorarioDetalhado, Medico,
  SolicitacaoDetalhada, SolicitacaoGerenciamento, StatusSolicitacao,
} from '@shared/agenda';

function conexao() {
  if (!banco) throw new ErroHttp(503, 'Banco de dados indisponível.');
  return banco;
}

function chave(horario: ChaveHorario) {
  return [horario.Médico.Código, horario.Data, horario.HoraInicio];
}

const filtroHorario = 'codmedico = $1 AND datahorario = $2::date AND horainicio = $3::time';
const futuro = "datahorario + horainicio > now() AT TIME ZONE 'America/Sao_Paulo'";
const ordemHorario = "ORDER BY datahorario, horainicio, dados->'Médico'->>'Nome'";
const ordemSolicitacao = 'ORDER BY datahorario, horainiciohorario, idsolicitacao';

async function horarioNaTransacao(client: PoolClient, horario: ChaveHorario) {
  const { rows: [atual] } = await client.query<{ status: string; futuro: boolean }>(
    `SELECT status, ${futuro} AS futuro FROM horario WHERE ${filtroHorario} FOR UPDATE`,
    chave(horario),
  );
  return atual;
}

async function dadosHorario(client: PoolClient, horario: ChaveHorario): Promise<HorarioDetalhado> {
  const { rows: [linha] } = await client.query<{ dados: HorarioDetalhado }>(
    `SELECT dados FROM web_horario WHERE ${filtroHorario}`, chave(horario),
  );
  return linha.dados;
}

export async function horariosNoBanco(filtros?: FiltrosHorarios): Promise<HorarioDetalhado[]> {
  const condicao = filtros
    ? `WHERE status = 'Liberado' AND ${futuro}
        AND ($1::text IS NULL OR cnpj = $1)
        AND ($2::text IS NULL OR EXISTS (
          SELECT 1 FROM medico_possui_especialidade me JOIN especialidade e ON e.id_especialidade = me.idespecialidade
          WHERE me.codmedico = web_horario.codmedico AND e.nome = $2
        ))
        AND ($3::text IS NULL OR to_char(datahorario, 'YYYY-MM-DD') = $3)`
    : '';
  const parametros = filtros ? [filtros.CNPJ, filtros.Especialidade, filtros.Data] : [];
  const { rows } = await conexao().query<{ dados: HorarioDetalhado }>(
    `SELECT dados FROM web_horario ${condicao} ${ordemHorario}`, parametros,
  );
  return rows.map(({ dados }) => dados);
}

export async function clinicasNoBanco(): Promise<Clinica[]> {
  const { rows } = await conexao().query<{ dados: Clinica }>(
    "SELECT dados FROM web_clinica ORDER BY dados->>'Nome'",
  );
  return rows.map(({ dados }) => dados);
}

export async function medicosNoBanco(): Promise<Medico[]> {
  const { rows } = await conexao().query<{ dados: Medico }>(
    "SELECT dados FROM web_medico ORDER BY dados->>'Nome'",
  );
  return rows.map(({ dados }) => dados);
}

export async function especialidadesNoBanco(): Promise<string[]> {
  const { rows } = await conexao().query<{ nome: string }>(
    'SELECT nome FROM especialidade ORDER BY nome',
  );
  return rows.map(({ nome }) => nome);
}

export async function cadastrarHorarioNoBanco(dados: DadosCadastroHorario): Promise<HorarioDetalhado> {
  if (dados.HoraFim <= dados.HoraInicio) {
    throw new ErroHttp(400, 'A hora final deve ser posterior à hora inicial.');
  }
  return transacao(conexao(), async (client) => {
    const medico = await client.query('SELECT 1 FROM medico WHERE codigo = $1 FOR UPDATE', [dados.Médico.Código]);
    if (!medico.rowCount) throw new ErroHttp(404, 'Médico não encontrado.');
    const clinica = await client.query('SELECT 1 FROM clinica WHERE cnpj = $1 FOR KEY SHARE', [dados.Clinica.CNPJ]);
    if (!clinica.rowCount) throw new ErroHttp(404, 'Clínica não encontrada.');
    const conflito = await client.query(
      'SELECT 1 FROM horario WHERE codmedico = $1 AND datahorario = $2 AND horainicio < $4 AND horafim > $3',
      [...chave(dados), dados.HoraFim],
    );
    if (conflito.rowCount) throw new ErroHttp(409, 'O médico já possui um horário neste período.');
    await client.query(
      "INSERT INTO horario (codmedico, datahorario, horainicio, horafim, cnpj, status) VALUES ($1, $2, $3, $4, $5, 'Bloqueado')",
      [...chave(dados), dados.HoraFim, dados.Clinica.CNPJ],
    );
    return dadosHorario(client, dados);
  });
}

export async function alterarHorarioNoBanco(alteracao: AlteracaoStatusHorario): Promise<HorarioDetalhado> {
  return transacao(conexao(), async (client) => {
    const atual = await horarioNaTransacao(client, alteracao);
    if (!atual) throw new ErroHttp(404, 'Horário não encontrado.');
    if (atual.status === 'Reservado') throw new ErroHttp(409, 'Horários reservados não podem ser alterados.');
    await client.query(`UPDATE horario SET status = $4 WHERE ${filtroHorario}`, [...chave(alteracao), alteracao.Status]);
    return dadosHorario(client, alteracao);
  });
}

export async function solicitacoesDoPacienteNoBanco(paciente: number): Promise<SolicitacaoDetalhada[]> {
  const { rows } = await conexao().query<{ dados: SolicitacaoDetalhada }>(
    `SELECT dados FROM web_solicitacao WHERE codpaciente = $1 ${ordemSolicitacao}`, [paciente],
  );
  return rows.map(({ dados }) => dados);
}

export async function solicitarNoBanco(horario: ChaveHorario, paciente: number): Promise<SolicitacaoDetalhada> {
  return transacao(conexao(), async (client) => {
    const atual = await horarioNaTransacao(client, horario);
    if (atual?.status !== 'Liberado' || !atual.futuro) {
      throw new ErroHttp(409, 'Este horário não está mais disponível. Escolha outro.');
    }
    const duplicada = await client.query(
      `SELECT 1 FROM solicitacao_agendamento WHERE
         (codmedicohorario, datahorario, horainiciohorario, codpaciente) = ($1, $2, $3, $4)
         AND status IN ('Em Analise', 'Aprovado')`, [...chave(horario), paciente],
    );
    if (duplicada.rowCount) throw new ErroHttp(409, 'Você já solicitou este horário.');
    const { rows: [nova] } = await client.query<{ idsolicitacao: number }>(
      `INSERT INTO solicitacao_agendamento
       (codmedicohorario, datahorario, horainiciohorario, codpaciente, tipoatendimento, status)
       VALUES ($1, $2, $3, $4, 'Presencial', 'Em Analise') RETURNING idsolicitacao`,
      [...chave(horario), paciente],
    );
    const { rows: [linha] } = await client.query<{ dados: SolicitacaoDetalhada }>(
      'SELECT dados FROM web_solicitacao WHERE idsolicitacao = $1', [nova.idsolicitacao],
    );
    return linha.dados;
  });
}

export async function cancelarNoBanco(codigo: number, paciente: number): Promise<void> {
  const removida = await conexao().query(
    "DELETE FROM solicitacao_agendamento WHERE idsolicitacao = $1 AND codpaciente = $2 AND status = 'Em Analise'",
    [codigo, paciente],
  );
  if (removida.rowCount) return;
  const existe = await conexao().query(
    'SELECT 1 FROM solicitacao_agendamento WHERE idsolicitacao = $1 AND codpaciente = $2', [codigo, paciente],
  );
  if (!existe.rowCount) throw new ErroHttp(404, 'Solicitação não encontrada.');
  throw new ErroHttp(409, 'Só é possível cancelar solicitações pendentes.');
}

export async function solicitacoesGerenciamentoNoBanco(status?: StatusSolicitacao): Promise<SolicitacaoGerenciamento[]> {
  const { rows } = await conexao().query<{ dados: SolicitacaoGerenciamento }>(
    `SELECT jsonb_set(dados, '{Paciente,Nome}', to_jsonb(nomepaciente)) AS dados
     FROM web_solicitacao WHERE ($1::text IS NULL OR dados->>'Status' = $1) ${ordemSolicitacao}`,
    [status],
  );
  return rows.map(({ dados }) => dados);
}

export async function decidirNoBanco(
  codigo: number, decisao: DecisaoSolicitacao, secretario: number, justificativaPreenchido: string,
): Promise<SolicitacaoGerenciamento> {
  if (decisao.Status === 'Recusada' && decisao.Justificativa.length > 500) {
    throw new ErroHttp(400, 'A justificativa deve ter até 500 caracteres.');
  }
  return transacao(conexao(), async (client) => {
    const { rows: [solicitacao] } = await client.query<{ dados: SolicitacaoDetalhada }>(
      'SELECT dados FROM web_solicitacao WHERE idsolicitacao = $1', [codigo],
    );
    if (!solicitacao) throw new ErroHttp(404, 'Solicitação não encontrada.');
    const horario = await horarioNaTransacao(client, solicitacao.dados);
    const pedido = await client.query<{ status: string }>(
      'SELECT status FROM solicitacao_agendamento WHERE idsolicitacao = $1 FOR UPDATE', [codigo],
    );
    if (!pedido.rowCount) throw new ErroHttp(404, 'Solicitação não encontrada.');
    if (pedido.rows[0].status !== 'Em Analise') throw new ErroHttp(409, 'Esta solicitação já foi confirmada ou recusada.');
    if (decisao.Status === 'Confirmada') {
      if (!horario?.futuro || horario.status !== 'Liberado') {
        throw new ErroHttp(409, 'O horário precisa estar liberado e ainda não ter começado.');
      }
      await client.query(`UPDATE horario SET status = 'Reservado' WHERE ${filtroHorario}`, chave(solicitacao.dados));
      await client.query(
        `UPDATE solicitacao_agendamento SET status = 'Negado', justificativarecusa = $5, codsecretario = $6
         WHERE (codmedicohorario, datahorario, horainiciohorario) = ($1, $2, $3)
         AND idsolicitacao <> $4 AND status = 'Em Analise'`,
        [...chave(solicitacao.dados), codigo, justificativaPreenchido, secretario],
      );
    }
    await client.query(
      'UPDATE solicitacao_agendamento SET status = $2, justificativarecusa = $3, codsecretario = $4 WHERE idsolicitacao = $1',
      [codigo, decisao.Status === 'Confirmada' ? 'Aprovado' : 'Negado',
        decisao.Status === 'Recusada' ? decisao.Justificativa : null, secretario],
    );
    const { rows: [linha] } = await client.query<{ dados: SolicitacaoGerenciamento }>(
      "SELECT jsonb_set(dados, '{Paciente,Nome}', to_jsonb(nomepaciente)) AS dados FROM web_solicitacao WHERE idsolicitacao = $1",
      [codigo],
    );
    return linha.dados;
  });
}

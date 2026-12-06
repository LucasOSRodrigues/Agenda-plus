import type { PoolClient } from 'pg';
import { banco, transacao } from '../database.js';
import { ErroHttp } from '../erros.js';
import type {
  DadosReservaMedicamento,
  MedicamentoDisponivel,
  ReservaDetalhada,
} from '@shared/agenda';

function conexao() {
  if (!banco) throw new ErroHttp(503, 'Banco de dados indisponível.');
  return banco;
}

export async function medicamentosDisponiveisNoBanco(cnpj?: string): Promise<MedicamentoDisponivel[]> {
  const { rows } = await conexao().query<{ dados: MedicamentoDisponivel }>(
    // A quantidade mostrada ao paciente já desconta as reservas que aguardam a secretária
    `SELECT wm.dados || jsonb_build_object('Quantidade', wm.quantidade - p.total) AS dados
     FROM web_medicamento wm
     CROSS JOIN LATERAL (
       SELECT COALESCE(SUM(r.quantidadesolicitada), 0)::int AS total FROM reserva r
       WHERE r.cnpj = wm.cnpj AND r.idmedicamento = wm.idmedicamento AND r.status = 'Em Analise'
     ) p
     WHERE wm.quantidade - p.total > 0 AND ($1::text IS NULL OR wm.cnpj = $1)
     ORDER BY wm.dados->>'Nome', wm.dados->'Clinica'->>'Nome'`,
    [cnpj ?? null],
  );
  return rows.map(({ dados }) => dados);
}

export async function reservasDoPacienteNoBanco(paciente: number): Promise<ReservaDetalhada[]> {
  const { rows } = await conexao().query<{ dados: ReservaDetalhada }>(
    `SELECT dados FROM web_reserva
     WHERE codpaciente = $1
     ORDER BY datareserva DESC, numero DESC`,
    [paciente],
  );
  return rows.map(({ dados }) => dados);
}

export async function reservarMedicamentoNoBanco(
  dados: DadosReservaMedicamento,
  paciente: number,
  arquivoReceita?: Buffer,
): Promise<ReservaDetalhada> {
  if (!Number.isInteger(dados.QuantidadeSolicitada) || dados.QuantidadeSolicitada <= 0) {
    throw new ErroHttp(400, 'A quantidade solicitada deve ser maior que zero.');
  }

  return transacao(conexao(), async (client: PoolClient) => {
    const { rows: [item] } = await client.query<{ quantidade: number; exigereceita: boolean }>(
      `SELECT d.quantidade, m.exigereceita
       FROM disponibiliza d
       JOIN medicamento m ON m.id_medicamento = d.idmedicamento
       WHERE d.cnpj = $1 AND d.idmedicamento = $2
       FOR UPDATE OF d`,
      [dados.Clinica.CNPJ, dados.Medicamento.Código],
    );

    if (!item) {
      throw new ErroHttp(404, 'Medicamento não encontrado nesta clínica.');
    }

    if (item.exigereceita && !arquivoReceita) {
      throw new ErroHttp(400, 'Este medicamento exige o envio da receita médica.');
    }

    const { rows: [pendentes] } = await client.query<{ total: string }>(
      `SELECT COALESCE(SUM(quantidadesolicitada), 0) AS total
       FROM reserva
       WHERE cnpj = $1 AND idmedicamento = $2 AND status = 'Em Analise'`,
      [dados.Clinica.CNPJ, dados.Medicamento.Código],
    );

    const disponivelReal = item.quantidade - Number(pendentes.total);
    if (disponivelReal < dados.QuantidadeSolicitada) {
      throw new ErroHttp(409, 'Quantidade indisponível em estoque para reserva.');
    }

    const { rows: [nova] } = await client.query<{ numero: number }>(
      `INSERT INTO reserva (quantidadesolicitada, status, datareserva, codpaciente, cnpj, idmedicamento)
       VALUES ($1, 'Em Analise', CURRENT_DATE, $2, $3, $4)
       RETURNING numero`,
      [dados.QuantidadeSolicitada, paciente, dados.Clinica.CNPJ, dados.Medicamento.Código],
    );

    if (arquivoReceita) {
      await client.query(
        `INSERT INTO receita (arquivoanexado, datavalidade, numeroreserva)
         VALUES ($1, $2::date, $3)`,
        [arquivoReceita, dados.DataValidadeReceita ?? null, nova.numero],
      );
    }

    const { rows: [linha] } = await client.query<{ dados: ReservaDetalhada }>(
      'SELECT dados FROM web_reserva WHERE numero = $1',
      [nova.numero],
    );
    return linha.dados;
  });
}
// Estoque de medicamentos e avaliação das reservas pela secretária (H11)
//
// Ordem dos bloqueios: primeiro a linha do estoque (disponibiliza), depois a reserva.
// É a mesma ordem da reserva feita pelo paciente, o que evita deadlock entre as duas.
import type { PoolClient } from 'pg';
import { banco, transacao } from '../database.js';
import { ErroHttp } from '../erros.js';
import type {
  AtualizacaoEstoque,
  DadosCadastroMedicamento,
  DecisaoReserva,
  ItemEstoque,
  ReservaGerenciamento,
  StatusReserva,
} from '@shared/agenda';

function conexao() {
  if (!banco) throw new ErroHttp(503, 'Banco de dados indisponível.');
  return banco;
}

const hoje = "(now() AT TIME ZONE 'America/Sao_Paulo')::date";

// Item do estoque com o total já comprometido em reservas pendentes
const selecaoEstoque = `
  SELECT wm.dados || jsonb_build_object('QuantidadePendente', p.total) AS dados
  FROM web_medicamento wm
  CROSS JOIN LATERAL (
    SELECT COALESCE(SUM(r.quantidadesolicitada), 0)::int AS total FROM reserva r
    WHERE r.cnpj = wm.cnpj AND r.idmedicamento = wm.idmedicamento AND r.status = 'Em Analise'
  ) p`;

const selecaoReserva = `
  SELECT jsonb_set(wr.dados, '{Paciente,Nome}', to_jsonb(u.nome)) AS dados
  FROM web_reserva wr JOIN usuario u ON u.codigo = wr.codpaciente`;

async function itemEstoque(client: PoolClient, cnpj: string, medicamento: number): Promise<ItemEstoque> {
  const { rows: [linha] } = await client.query<{ dados: ItemEstoque }>(
    `${selecaoEstoque} WHERE wm.cnpj = $1 AND wm.idmedicamento = $2`, [cnpj, medicamento],
  );
  return linha.dados;
}

export async function estoqueNoBanco(cnpj?: string): Promise<ItemEstoque[]> {
  const { rows } = await conexao().query<{ dados: ItemEstoque }>(
    `${selecaoEstoque} WHERE ($1::text IS NULL OR wm.cnpj = $1)
     ORDER BY wm.dados->>'Nome', wm.dados->'Clinica'->>'Nome'`,
    [cnpj ?? null],
  );
  return rows.map(({ dados }) => dados);
}

export async function cadastrarMedicamentoNoBanco(dados: DadosCadastroMedicamento): Promise<ItemEstoque> {
  return transacao(conexao(), async (client) => {
    const clinica = await client.query('SELECT 1 FROM clinica WHERE cnpj = $1 FOR KEY SHARE', [dados.Clinica.CNPJ]);
    if (!clinica.rowCount) throw new ErroHttp(404, 'Clínica não encontrada.');

    // Reaproveita o medicamento se já existir um com o mesmo nome e dosagem
    const { rows: [novo] } = await client.query<{ id_medicamento: number }>(
      `INSERT INTO medicamento (nome, dosagem, exigereceita) VALUES ($1, $2, $3)
       ON CONFLICT (lower(nome), dosagem) DO NOTHING RETURNING id_medicamento`,
      [dados.Nome, dados.Dosagem, dados.ExigeReceita],
    );
    let codigo = novo?.id_medicamento;
    if (codigo === undefined) {
      const { rows: [existente] } = await client.query<{ id_medicamento: number; exigereceita: boolean }>(
        'SELECT id_medicamento, exigereceita FROM medicamento WHERE lower(nome) = lower($1) AND dosagem = $2',
        [dados.Nome, dados.Dosagem],
      );
      if (existente.exigereceita !== dados.ExigeReceita) {
        throw new ErroHttp(409, `${dados.Nome} ${dados.Dosagem} mg já está cadastrado como ${
          existente.exigereceita ? 'medicamento que exige receita' : 'medicamento sem receita'}.`);
      }
      codigo = existente.id_medicamento;
    }

    const inserido = await client.query(
      `INSERT INTO disponibiliza (cnpj, idmedicamento, quantidade) VALUES ($1, $2, $3)
       ON CONFLICT (cnpj, idmedicamento) DO NOTHING`,
      [dados.Clinica.CNPJ, codigo, dados.Quantidade],
    );
    if (!inserido.rowCount) {
      throw new ErroHttp(409, 'Este medicamento já está no estoque desta clínica. Atualize a quantidade na lista.');
    }
    return itemEstoque(client, dados.Clinica.CNPJ, codigo);
  });
}

export async function atualizarEstoqueNoBanco(alteracao: AtualizacaoEstoque): Promise<ItemEstoque> {
  return transacao(conexao(), async (client) => {
    const atualizado = await client.query(
      'UPDATE disponibiliza SET quantidade = $3 WHERE cnpj = $1 AND idmedicamento = $2',
      [alteracao.Clinica.CNPJ, alteracao.Medicamento.Código, alteracao.Quantidade],
    );
    if (!atualizado.rowCount) throw new ErroHttp(404, 'Medicamento não encontrado no estoque desta clínica.');
    return itemEstoque(client, alteracao.Clinica.CNPJ, alteracao.Medicamento.Código);
  });
}

export async function reservasGerenciamentoNoBanco(status?: StatusReserva): Promise<ReservaGerenciamento[]> {
  const { rows } = await conexao().query<{ dados: ReservaGerenciamento }>(
    `${selecaoReserva} WHERE ($1::text IS NULL OR wr.dados->>'Status' = $1)
     ORDER BY wr.datareserva, wr.numero`,
    [status ?? null],
  );
  return rows.map(({ dados }) => dados);
}

// Arquivo da receita anexada à reserva, como foi enviado pelo paciente
export async function receitaDaReservaNoBanco(numero: number): Promise<Buffer> {
  const { rows: [receita] } = await conexao().query<{ arquivo: Buffer | null }>(
    'SELECT arquivoanexado AS arquivo FROM receita WHERE numeroreserva = $1', [numero],
  );
  if (!receita?.arquivo) throw new ErroHttp(404, 'Esta reserva não tem receita anexada.');
  return receita.arquivo;
}

export async function decidirReservaNoBanco(
  numero: number, decisao: DecisaoReserva, secretario: number,
): Promise<ReservaGerenciamento> {
  if (decisao.Status === 'Recusada' && decisao.Justificativa.length > 500) {
    throw new ErroHttp(400, 'A justificativa deve ter até 500 caracteres.');
  }
  return transacao(conexao(), async (client) => {
    const { rows: [chave] } = await client.query<{ cnpj: string; idmedicamento: number }>(
      'SELECT cnpj, idmedicamento FROM reserva WHERE numero = $1', [numero],
    );
    if (!chave) throw new ErroHttp(404, 'Reserva não encontrada.');

    const { rows: [estoque] } = await client.query<{ quantidade: number; exigereceita: boolean }>(
      `SELECT d.quantidade, m.exigereceita FROM disponibiliza d
       JOIN medicamento m ON m.id_medicamento = d.idmedicamento
       WHERE d.cnpj = $1 AND d.idmedicamento = $2 FOR UPDATE OF d`,
      [chave.cnpj, chave.idmedicamento],
    );
    const { rows: [reserva] } = await client.query<{ status: string; quantidadesolicitada: number }>(
      'SELECT status, quantidadesolicitada FROM reserva WHERE numero = $1 FOR UPDATE', [numero],
    );
    if (reserva.status !== 'Em Analise') {
      throw new ErroHttp(409, 'Esta reserva já foi aprovada ou recusada.');
    }

    if (decisao.Status === 'Recusada') {
      await client.query(
        "UPDATE reserva SET status = 'Negado', justificativarecusa = $2, codsecretario = $3 WHERE numero = $1",
        [numero, decisao.Justificativa, secretario],
      );
    } else {
      if (estoque.exigereceita) {
        const { rows: [receita] } = await client.query<{ validade: string | null; vencida: boolean }>(
          `SELECT to_char(datavalidade, 'DD/MM/YYYY') AS validade, datavalidade < ${hoje} AS vencida
           FROM receita WHERE numeroreserva = $1 AND arquivoanexado IS NOT NULL`,
          [numero],
        );
        if (!receita) throw new ErroHttp(409, 'Este medicamento exige receita, e a reserva não tem receita anexada.');
        if (receita.vencida) {
          throw new ErroHttp(409, `A receita venceu em ${receita.validade}. Recuse a reserva informando o motivo.`);
        }
      }
      if (estoque.quantidade < reserva.quantidadesolicitada) {
        throw new ErroHttp(409, `Estoque insuficiente: há ${estoque.quantidade} unidade(s) e a reserva pede ${
          reserva.quantidadesolicitada}. Atualize o estoque ou recuse a reserva.`);
      }
      await client.query(
        'UPDATE disponibiliza SET quantidade = quantidade - $3 WHERE cnpj = $1 AND idmedicamento = $2',
        [chave.cnpj, chave.idmedicamento, reserva.quantidadesolicitada],
      );
      await client.query(
        "UPDATE reserva SET status = 'Aprovado', justificativarecusa = NULL, codsecretario = $2 WHERE numero = $1",
        [numero, secretario],
      );
    }

    const { rows: [linha] } = await client.query<{ dados: ReservaGerenciamento }>(
      `${selecaoReserva} WHERE wr.numero = $1`, [numero],
    );
    return linha.dados;
  });
}

// Testes das rotas de estoque e avaliação de reservas da secretária (H11)
// O banco é trocado por funções falsas: cada teste diz o que o PostgreSQL responderia.
// Dentro da transação, o "client" falso responde conforme o texto do SQL recebido.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

const query = vi.hoisted(() => vi.fn());
const consultaTransacao = vi.hoisted(() => vi.fn());
vi.mock('../../src/database.js', () => ({
  banco: { query },
  transacao: async (_pool: unknown, operacao: (client: unknown) => Promise<unknown>) =>
    operacao({ query: consultaTransacao }),
}));

import app from '../../src/app.js';

const COOKIE = `agenda_sessao=${'a'.repeat(64)}`;
const CNPJ = '11222333000181';

// Sessão válida: "permitido" diz se a conta é de secretária
function sessao(permitido = true) {
  query.mockImplementation(async (sql: string) => {
    if (sql.includes('FROM sessao_web')) return { rows: [{ codigo: 9, permitido }] };
    return { rows: [] };
  });
}

type CenarioReserva = {
  status?: string;
  solicitada?: number;
  emEstoque?: number;
  exigeReceita?: boolean;
  receita?: { validade: string | null; vencida: boolean | null } | null; // null = sem receita anexada
};

// Responde às consultas feitas ao aprovar ou recusar uma reserva
function reserva({ status = 'Em Analise', solicitada = 3, emEstoque = 10, exigeReceita = true,
  receita = { validade: null, vencida: null } }: CenarioReserva = {}) {
  consultaTransacao.mockImplementation(async (sql: string) => {
    if (sql.startsWith('SELECT cnpj, idmedicamento')) return { rows: [{ cnpj: CNPJ, idmedicamento: 1 }] };
    if (sql.includes('FOR UPDATE OF d')) return { rows: [{ quantidade: emEstoque, exigereceita: exigeReceita }] };
    if (sql.includes('FROM reserva WHERE numero = $1 FOR UPDATE')) {
      return { rows: [{ status, quantidadesolicitada: solicitada }] };
    }
    if (sql.includes('FROM receita')) return { rows: receita ? [receita] : [] };
    if (sql.includes('FROM web_reserva')) return { rows: [{ dados: { Número: 1, Status: 'Confirmada' } }] };
    return { rows: [], rowCount: 1 };
  });
}

function comandos(trecho: string) {
  return consultaTransacao.mock.calls.filter(([sql]) => String(sql).includes(trecho));
}

// Só os comandos que alteram dados (os SELECT ... FOR UPDATE não contam)
function alteracoes() {
  return consultaTransacao.mock.calls.filter(([sql]) => String(sql).trimStart().startsWith('UPDATE'));
}

beforeEach(() => {
  query.mockReset();
  consultaTransacao.mockReset();
});

describe('acesso às rotas de estoque', () => {
  it('sem login responde 401', async () => {
    const resposta = await request(app).get('/gerenciamento/estoque');
    expect(resposta.status).toBe(401);
  });

  it('com login de paciente responde 403', async () => {
    sessao(false);
    const resposta = await request(app).get('/gerenciamento/reservas').set('Cookie', COOKIE);
    expect(resposta.status).toBe(403);
  });
});

describe('validação dos dados', () => {
  beforeEach(() => sessao());

  it('recusa cadastro de medicamento com dosagem inválida', async () => {
    const resposta = await request(app).post('/gerenciamento/medicamentos').set('Cookie', COOKIE)
      .send({ Nome: 'Dipirona', Dosagem: -5, ExigeReceita: false, Clinica: { CNPJ }, Quantidade: 10 });
    expect(resposta.status).toBe(400);
  });

  it('aceita dosagem com duas casas decimais', async () => {
    consultaTransacao.mockImplementation(async (sql: string) => {
      if (sql.includes('INSERT INTO medicamento')) return { rows: [{ id_medicamento: 7 }], rowCount: 1 };
      if (sql.includes('web_medicamento')) return { rows: [{ dados: { Código: 7 } }] };
      return { rows: [], rowCount: 1 };
    });
    const resposta = await request(app).post('/gerenciamento/medicamentos').set('Cookie', COOKIE)
      .send({ Nome: 'Levotiroxina', Dosagem: 0.15, ExigeReceita: true, Clinica: { CNPJ }, Quantidade: 0 });
    expect(resposta.status).toBe(201);
  });

  it('recusa quantidade negativa no estoque', async () => {
    const resposta = await request(app).patch('/gerenciamento/estoque').set('Cookie', COOKIE)
      .send({ Clinica: { CNPJ }, Medicamento: { Código: 1 }, Quantidade: -1 });
    expect(resposta.status).toBe(400);
  });

  it('recusa filtro de status inválido', async () => {
    const resposta = await request(app).get('/gerenciamento/reservas?Status=Aprovado').set('Cookie', COOKIE);
    expect(resposta.status).toBe(400);
  });

  it('exige justificativa para recusar', async () => {
    const resposta = await request(app).patch('/gerenciamento/reservas/1').set('Cookie', COOKIE)
      .send({ Status: 'Recusada', Justificativa: '   ' });
    expect(resposta.status).toBe(400);
    expect(resposta.body).toEqual({ erro: 'Informe a justificativa da recusa.' });
  });
});

describe('PATCH /gerenciamento/reservas/:numero', () => {
  beforeEach(() => sessao());

  it('aprovar dá baixa no estoque com a quantidade da reserva', async () => {
    reserva({ solicitada: 3, emEstoque: 10, receita: { validade: null, vencida: null } });

    const resposta = await request(app).patch('/gerenciamento/reservas/1').set('Cookie', COOKIE)
      .send({ Status: 'Confirmada' });

    expect(resposta.status).toBe(200);
    const baixa = comandos('UPDATE disponibiliza SET quantidade = quantidade - $3');
    expect(baixa).toHaveLength(1);
    expect(baixa[0][1]).toEqual([CNPJ, 1, 3]);
    expect(comandos("status = 'Aprovado'")).toHaveLength(1);
  });

  it('não aprova sem estoque suficiente', async () => {
    reserva({ solicitada: 5, emEstoque: 2 });

    const resposta = await request(app).patch('/gerenciamento/reservas/1').set('Cookie', COOKIE)
      .send({ Status: 'Confirmada' });

    expect(resposta.status).toBe(409);
    expect(comandos('UPDATE disponibiliza')).toHaveLength(0);
  });

  it('não aprova com a receita vencida', async () => {
    reserva({ receita: { validade: '01/12/2026', vencida: true } });

    const resposta = await request(app).patch('/gerenciamento/reservas/1').set('Cookie', COOKIE)
      .send({ Status: 'Confirmada' });

    expect(resposta.status).toBe(409);
    expect(resposta.body.erro).toContain('01/12/2026');
    expect(alteracoes()).toHaveLength(0);
  });

  it('não aprova medicamento que exige receita quando não há receita anexada', async () => {
    reserva({ exigeReceita: true, receita: null });

    const resposta = await request(app).patch('/gerenciamento/reservas/1').set('Cookie', COOKIE)
      .send({ Status: 'Confirmada' });

    expect(resposta.status).toBe(409);
    expect(alteracoes()).toHaveLength(0);
  });

  it('recusar não mexe no estoque e grava a justificativa', async () => {
    reserva();

    const resposta = await request(app).patch('/gerenciamento/reservas/1').set('Cookie', COOKIE)
      .send({ Status: 'Recusada', Justificativa: 'Receita ilegível' });

    expect(resposta.status).toBe(200);
    expect(comandos('UPDATE disponibiliza')).toHaveLength(0);
    expect(comandos("status = 'Negado'")[0][1]).toEqual([1, 'Receita ilegível', 9]);
  });

  it('não decide de novo uma reserva já avaliada', async () => {
    reserva({ status: 'Aprovado' });

    const resposta = await request(app).patch('/gerenciamento/reservas/1').set('Cookie', COOKIE)
      .send({ Status: 'Recusada', Justificativa: 'Mudei de ideia' });

    expect(resposta.status).toBe(409);
  });
});

describe('GET /gerenciamento/reservas/:numero/receita', () => {
  it('devolve o PDF com o tipo correto', async () => {
    query.mockImplementation(async (sql: string) => {
      if (sql.includes('FROM sessao_web')) return { rows: [{ codigo: 9, permitido: true }] };
      if (sql.includes('FROM receita')) return { rows: [{ arquivo: Buffer.from('%PDF-1.7 teste') }] };
      return { rows: [] };
    });

    const resposta = await request(app).get('/gerenciamento/reservas/1/receita').set('Cookie', COOKIE);

    expect(resposta.status).toBe(200);
    expect(resposta.headers['content-type']).toBe('application/pdf');
    expect(resposta.headers['x-content-type-options']).toBe('nosniff');
  });
});

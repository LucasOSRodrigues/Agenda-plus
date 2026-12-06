// Testes das rotas do portal do médico: agenda (H12) e dados básicos do paciente (H13)
// O banco é trocado por uma função falsa: cada teste diz o que o PostgreSQL responderia

import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { gerarHashSenha } from '../../src/senhas.js';

const query = vi.hoisted(() => vi.fn());
vi.mock('../../src/database.js', () => ({ banco: { query }, transacao: vi.fn() }));

import app from '../../src/app.js';

const COOKIE = `agenda_sessao=${'a'.repeat(64)}`;
const MEDICO = 4;

// Sessão válida de médico (ou de outro papel, com permitido = false);
// "resposta" é o que as consultas da agenda ou do paciente devolvem
function banco({ permitido = true, resposta = [] as unknown[] } = {}) {
  query.mockImplementation(async (sql: string) => {
    if (sql.includes('FROM sessao_web')) return { rows: [{ codigo: MEDICO, permitido }] };
    return { rows: resposta };
  });
}

// Parâmetros da consulta feita depois da verificação da sessão
function parametrosDaConsulta() {
  const chamada = query.mock.calls.find(([sql]) => !String(sql).includes('FROM sessao_web'));
  return chamada?.[1];
}

beforeEach(() => {
  query.mockReset();
});

describe('login do médico', () => {
  it('a busca do login aceita contas de médico', async () => {
    const senha = 'senha1234';
    query.mockImplementation(async (sql: string) => ({
      rows: sql.includes('WHERE u.cpf') ? [{ codigo: MEDICO, senha: gerarHashSenha(senha), ativo: true }] : [],
    }));

    const resposta = await request(app).post('/login').send({ CPF: '12345678909', Senha: senha });

    expect(resposta.status).toBe(204);
    const busca = query.mock.calls.find(([sql]) => String(sql).includes('WHERE u.cpf'));
    expect(String(busca?.[0])).toContain('FROM medico m');
  });

  it('GET /sessao reconhece o papel Médico', async () => {
    query.mockResolvedValue({ rows: [{ Nome: 'Dr. Ana', Papel: 'Médico' }] });
    const resposta = await request(app).get('/sessao').set('Cookie', COOKIE);
    expect(resposta.body).toEqual({ Nome: 'Dr. Ana', Papel: 'Médico' });
    expect(String(query.mock.calls[0][0])).toContain("THEN 'Médico'");
  });
});

describe('GET /medico/agenda', () => {
  it('sem login responde 401', async () => {
    const resposta = await request(app).get('/medico/agenda');
    expect(resposta.status).toBe(401);
  });

  it('com login de outro papel responde 403', async () => {
    banco({ permitido: false });
    const resposta = await request(app).get('/medico/agenda').set('Cookie', COOKIE);
    expect(resposta.status).toBe(403);
    expect(String(query.mock.calls[0][0])).toContain('LEFT JOIN medico r');
  });

  it('busca só os atendimentos do médico logado, no dia pedido', async () => {
    banco({ resposta: [{ dados: { Código: 1, Status: 'Confirmada' } }] });

    const resposta = await request(app).get('/medico/agenda?Data=2026-12-07').set('Cookie', COOKIE);

    expect(resposta.status).toBe(200);
    expect(resposta.body).toEqual([{ Código: 1, Status: 'Confirmada' }]);
    expect(parametrosDaConsulta()).toEqual([MEDICO, '2026-12-07']);
  });

  it('sem data busca os próximos atendimentos', async () => {
    banco();
    const resposta = await request(app).get('/medico/agenda').set('Cookie', COOKIE);
    expect(resposta.status).toBe(200);
    expect(parametrosDaConsulta()).toEqual([MEDICO, null]);
  });

  it('recusa data inválida', async () => {
    banco();
    const resposta = await request(app).get('/medico/agenda?Data=2026-02-30').set('Cookie', COOKIE);
    expect(resposta.status).toBe(400);
  });
});

describe('GET /medico/pacientes/:codigo', () => {
  it('devolve os dados básicos de um paciente da agenda do médico', async () => {
    const paciente = {
      Código: 5, Nome: 'Ana', DataNascimento: '1990-05-01',
      Telefone: '31999990000', 'E-mail': 'ana@exemplo.com', CNS: '900000000000001',
    };
    banco({ resposta: [paciente] });

    const resposta = await request(app).get('/medico/pacientes/5').set('Cookie', COOKIE);

    expect(resposta.status).toBe(200);
    expect(resposta.body).toEqual(paciente);
    expect(resposta.body).not.toHaveProperty('CPF');
    expect(parametrosDaConsulta()).toEqual([MEDICO, 5]);
  });

  it('paciente sem atendimento confirmado com o médico responde 404', async () => {
    banco({ resposta: [] });
    const resposta = await request(app).get('/medico/pacientes/6').set('Cookie', COOKIE);
    expect(resposta.status).toBe(404);
  });

  it('código inválido responde 400', async () => {
    banco();
    const resposta = await request(app).get('/medico/pacientes/abc').set('Cookie', COOKIE);
    expect(resposta.status).toBe(400);
  });
});

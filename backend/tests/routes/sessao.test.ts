// Testes das rotas de login e sessão (história H01)
// Chamam a API de verdade (rota + validação), sem ligar o servidor, usando o supertest
// O banco é trocado por uma função falsa: cada teste diz o que o PostgreSQL responderia

import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { gerarHashSenha } from '../../src/senhas.js';

const query = vi.hoisted(() => vi.fn());
vi.mock('../../src/database.js', () => ({ banco: { query }, transacao: vi.fn() }));

import app from '../../src/app.js';

const CPF = '52998224725';
const SENHA = 'senha1234';
const HASH = gerarHashSenha(SENHA);
const TOKEN = 'a'.repeat(64);

type Conta = { codigo: number; senha: string; ativo: boolean };

// Responde só à busca do login; qualquer outro comando (INSERT/DELETE) devolve vazio
function bancoComConta(conta?: Conta) {
  query.mockImplementation(async (...args: unknown[]) => {
    return { rows: String(args[0]).includes('WHERE u.cpf') && conta ? [conta] : [] };
  });
}

function sessoesCriadas() {
  return query.mock.calls.filter(([sql]) => String(sql).includes('INSERT INTO sessao_web'));
}

beforeEach(() => {
  query.mockReset();
});

describe('POST /login', () => {
  it('com CPF e senha corretos responde 204 e cria o cookie da sessão', async () => {
    bancoComConta({ codigo: 7, senha: HASH, ativo: true });

    const resposta = await request(app).post('/login').send({ CPF, Senha: SENHA });

    expect(resposta.status).toBe(204);
    const cookie = String(resposta.headers['set-cookie']);
    expect(cookie).toMatch(/agenda_sessao=[a-f0-9]{64}/);
    expect(cookie).toContain('HttpOnly');
    expect(sessoesCriadas()).toHaveLength(1);
  });

  it('aceita o CPF com pontos e traço', async () => {
    bancoComConta({ codigo: 7, senha: HASH, ativo: true });
    const resposta = await request(app).post('/login').send({ CPF: '529.982.247-25', Senha: SENHA });
    expect(resposta.status).toBe(204);
  });

  it('com senha errada responde 401 e não cria sessão', async () => {
    bancoComConta({ codigo: 7, senha: HASH, ativo: true });

    const resposta = await request(app).post('/login').send({ CPF, Senha: 'errada1234' });

    expect(resposta.status).toBe(401);
    expect(resposta.body).toEqual({ erro: 'CPF ou senha inválidos.' });
    expect(sessoesCriadas()).toHaveLength(0);
  });

  it('com CPF que não existe responde a mesma mensagem da senha errada', async () => {
    bancoComConta(undefined);

    const resposta = await request(app).post('/login').send({ CPF, Senha: SENHA });

    expect(resposta.status).toBe(401);
    expect(resposta.body).toEqual({ erro: 'CPF ou senha inválidos.' });
  });

  it('conta inativa com a senha certa responde 403 e não cria sessão', async () => {
    bancoComConta({ codigo: 7, senha: HASH, ativo: false });

    const resposta = await request(app).post('/login').send({ CPF, Senha: SENHA });

    expect(resposta.status).toBe(403);
    expect(resposta.body).toEqual({ erro: 'Conta inativa. Procure a clínica.' });
    expect(sessoesCriadas()).toHaveLength(0);
  });

  it('conta inativa com a senha errada responde 401, sem revelar que está inativa', async () => {
    bancoComConta({ codigo: 7, senha: HASH, ativo: false });

    const resposta = await request(app).post('/login').send({ CPF, Senha: 'errada1234' });

    expect(resposta.status).toBe(401);
    expect(resposta.body).toEqual({ erro: 'CPF ou senha inválidos.' });
  });

  it.each([
    ['CPF inválido', { CPF: '11111111111', Senha: SENHA }],
    ['senha em branco', { CPF, Senha: '' }],
    ['corpo vazio', {}],
  ])('responde 400 com %s', async (_nome, corpo) => {
    const resposta = await request(app).post('/login').send(corpo);
    expect(resposta.status).toBe(400);
    expect(query).not.toHaveBeenCalled();
  });
});

describe('GET /sessao', () => {
  it('sem cookie responde 401', async () => {
    const resposta = await request(app).get('/sessao');
    expect(resposta.status).toBe(401);
  });

  it('com sessão válida devolve nome e papel', async () => {
    query.mockResolvedValue({ rows: [{ Nome: 'Maria', Papel: 'Paciente' }] });

    const resposta = await request(app).get('/sessao').set('Cookie', `agenda_sessao=${TOKEN}`);

    expect(resposta.status).toBe(200);
    expect(resposta.body).toEqual({ Nome: 'Maria', Papel: 'Paciente' });
    // A consulta só vale para conta ativa
    expect(String(query.mock.calls[0][0])).toContain('u.ativo');
  });
});

describe('rotas protegidas', () => {
  it('sessão de conta desativada (a consulta não acha nada) responde 401', async () => {
    query.mockResolvedValue({ rows: [] });

    const resposta = await request(app).get('/solicitacoes').set('Cookie', `agenda_sessao=${TOKEN}`);

    expect(resposta.status).toBe(401);
    expect(String(query.mock.calls[0][0])).toContain('u.ativo');
  });
});

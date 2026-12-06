// Testes das rotas de login e sessão (história H01)
// Chamam a API de verdade (rota + validação), sem ligar o servidor, usando o supertest
// O banco é trocado por uma função falsa: cada teste diz o que o PostgreSQL responderia

import { createHash } from 'node:crypto';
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

// Mesma conta que o servidor faria: o banco guarda só o SHA-256 do token, nunca o token
function hashDe(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

describe('POST /login: como a sessão é criada', () => {
  beforeEach(() => bancoComConta({ codigo: 7, senha: HASH, ativo: true }));

  it('o cookie vale 8 horas, vale só para o site e não pode ser lido por script', async () => {
    const resposta = await request(app).post('/login').send({ CPF, Senha: SENHA });

    const cookie = String(resposta.headers['set-cookie']);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('Path=/');
    expect(cookie).toContain('Max-Age=28800');
  });

  it('guarda no banco só o hash do token, a conta certa e a validade de 8 horas', async () => {
    const antes = Date.now();
    const resposta = await request(app).post('/login').send({ CPF, Senha: SENHA });

    const token = String(resposta.headers['set-cookie']).match(/agenda_sessao=([a-f0-9]{64})/)![1];
    const [, [hashGuardado, codigo, expiraEm]] = sessoesCriadas()[0] as [string, [string, number, Date]];
    expect(hashGuardado).toBe(hashDe(token));
    expect(hashGuardado).not.toBe(token);
    expect(codigo).toBe(7);
    expect(expiraEm.getTime() - antes).toBeGreaterThan(8 * 60 * 60 * 1000 - 5000);
    expect(expiraEm.getTime() - antes).toBeLessThan(8 * 60 * 60 * 1000 + 5000);
  });

  it('cada login gera um token diferente', async () => {
    const um = await request(app).post('/login').send({ CPF, Senha: SENHA });
    const dois = await request(app).post('/login').send({ CPF, Senha: SENHA });
    expect(String(um.headers['set-cookie'])).not.toBe(String(dois.headers['set-cookie']));
  });

  it('entrar de novo apaga a sessão anterior do mesmo navegador', async () => {
    await request(app).post('/login').set('Cookie', `agenda_sessao=${TOKEN}`).send({ CPF, Senha: SENHA });

    const apagou = query.mock.calls.find(([sql]) => String(sql).startsWith('DELETE FROM sessao_web'));
    expect(apagou?.[1]).toEqual([hashDe(TOKEN)]);
  });

  it('recusa senha com mais de 1024 caracteres sem consultar o banco', async () => {
    const resposta = await request(app).post('/login').send({ CPF, Senha: 'a'.repeat(1025) });
    expect(resposta.status).toBe(400);
    expect(query).not.toHaveBeenCalled();
  });
});

describe('POST /logout', () => {
  it('apaga a sessão do banco e limpa o cookie', async () => {
    query.mockResolvedValue({ rows: [] });

    const resposta = await request(app).post('/logout').set('Cookie', `agenda_sessao=${TOKEN}`);

    expect(resposta.status).toBe(204);
    expect(String(resposta.headers['set-cookie'])).toMatch(/agenda_sessao=;.*Expires=/);
    expect(query).toHaveBeenCalledWith('DELETE FROM sessao_web WHERE token_hash = $1', [hashDe(TOKEN)]);
  });

  it('sem cookie responde 204 e não toca no banco', async () => {
    const resposta = await request(app).post('/logout');
    expect(resposta.status).toBe(204);
    expect(query).not.toHaveBeenCalled();
  });
});

describe('acesso por papel', () => {
  // Cada rota exige um papel; quem tem sessão válida de outro papel recebe 403
  it.each([
    ['GET', '/gerenciamento/horarios', 'secretario'],
    ['GET', '/solicitacoes', 'paciente'],
    ['POST', '/equipe', 'administrador'],
  ] as const)('%s %s exige o papel %s', async (metodo, rota, papel) => {
    query.mockResolvedValue({ rows: [{ codigo: 5, permitido: false }] });

    const resposta = await request(app)
      [metodo.toLowerCase() as 'get' | 'post'](rota)
      .set('Cookie', `agenda_sessao=${TOKEN}`)
      .send({});

    expect(resposta.status).toBe(403);
    expect(String(query.mock.calls[0][0])).toContain(`LEFT JOIN ${papel} r`);
  });

  it.each([
    ['GET', '/gerenciamento/horarios'],
    ['GET', '/solicitacoes'],
    ['POST', '/equipe'],
  ] as const)('%s %s sem cookie responde 401', async (metodo, rota) => {
    const resposta = await request(app)[metodo.toLowerCase() as 'get' | 'post'](rota).send({});
    expect(resposta.status).toBe(401);
  });

  it('cookie com formato inválido é tratado como sem sessão, sem consultar o banco', async () => {
    const resposta = await request(app).get('/solicitacoes').set('Cookie', 'agenda_sessao=abc');
    expect(resposta.status).toBe(401);
    expect(query).not.toHaveBeenCalled();
  });
});

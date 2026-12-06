// Login e sessão quando o backend sobe sem DATABASE_URL (banco === undefined)
// Fica em arquivo separado porque o banco falso é definido uma vez por arquivo de teste

import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';

vi.mock('../../src/database.js', () => ({ banco: undefined, transacao: vi.fn() }));

import app from '../../src/app.js';

describe('sem banco de dados', () => {
  it('POST /login responde 503 com mensagem clara', async () => {
    const resposta = await request(app).post('/login').send({ CPF: '52998224725', Senha: 'senha1234' });
    expect(resposta.status).toBe(503);
    expect(resposta.body).toEqual({ erro: 'Banco de dados indisponível para login.' });
  });

  it('GET /sessao responde 401', async () => {
    const resposta = await request(app).get('/sessao').set('Cookie', `agenda_sessao=${'a'.repeat(64)}`);
    expect(resposta.status).toBe(401);
  });

  it('GET /gerenciamento/estoque responde 503, porque o estoque precisa do banco', async () => {
    const resposta = await request(app).get('/gerenciamento/estoque');
    expect(resposta.status).toBe(503);
  });

  it('POST /logout responde 204 mesmo assim', async () => {
    const resposta = await request(app).post('/logout');
    expect(resposta.status).toBe(204);
  });
});

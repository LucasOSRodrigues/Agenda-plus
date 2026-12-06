import { createHash, randomBytes } from 'node:crypto';
import { Router, type Request } from 'express';
import { banco } from '../database.js';
import { ErroHttp } from '../erros.js';
import { gerarHashSenha, verificarSenha } from '../senhas.js';
import { cpfValido, soNumeros, texto } from '../validacoes.js';

const router = Router();
const cookie = 'agenda_sessao';
const duracao = 8 * 60 * 60 * 1000;
const opcoes = { httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production', path: '/' };
const hashInexistente = gerarHashSenha(randomBytes(32).toString('hex'));

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function tokenDaSessao(req: Request): string | undefined {
  return req.headers.cookie?.match(/(?:^|;\s*)agenda_sessao=([a-f0-9]{64})(?:;|$)/)?.[1];
}

export async function exigirSessao(req: Request, papel: 'paciente' | 'secretario' | 'administrador' | 'medico'): Promise<number> {
  const token = tokenDaSessao(req);
  if (!banco || !token) throw new ErroHttp(401, 'Entre na sua conta.');
  const { rows: [usuario] } = await banco.query<{ codigo: number; permitido: boolean }>(
    `SELECT s.codusuario AS codigo, r.codigo IS NOT NULL AS permitido
     FROM sessao_web s JOIN usuario u ON u.codigo = s.codusuario
     LEFT JOIN ${papel} r ON r.codigo = s.codusuario
     WHERE s.token_hash = $1 AND s.expira_em > now() AND u.ativo`,
    [hashToken(token)],
  );
  if (!usuario) throw new ErroHttp(401, 'Entre na sua conta.');
  if (!usuario.permitido) throw new ErroHttp(403, 'Sua conta não tem acesso a esta área.');
  return usuario.codigo;
}

router.post('/login', async (req, res) => {
  if (!banco) throw new ErroHttp(503, 'Banco de dados indisponível para login.');

  const { CPF, Senha } = req.body ?? {};
  const cpf = soNumeros(texto(CPF));
  if (!cpfValido(cpf) || typeof Senha !== 'string' || !Senha || Senha.length > 1024) {
    throw new ErroHttp(400, 'Informe um CPF válido e a senha.');
  }

  const { rows: [usuario] } = await banco.query<{ codigo: number; senha: string; ativo: boolean }>(
    'SELECT u.codigo, u.senha, u.ativo FROM usuario u WHERE u.cpf = $1 AND (EXISTS (SELECT 1 FROM paciente p WHERE p.codigo = u.codigo) OR EXISTS (SELECT 1 FROM secretario s WHERE s.codigo = u.codigo) OR EXISTS (SELECT 1 FROM administrador a WHERE a.codigo = u.codigo) OR EXISTS (SELECT 1 FROM medico m WHERE m.codigo = u.codigo))',
    [cpf],
  );
  if (!verificarSenha(Senha, usuario?.senha ?? hashInexistente) || !usuario) {
    throw new ErroHttp(401, 'CPF ou senha inválidos.');
  }
  // Só quem acertou a senha fica sabendo que a conta está inativa
  if (!usuario.ativo) throw new ErroHttp(403, 'Conta inativa. Procure a clínica.');

  const anterior = tokenDaSessao(req);
  const token = randomBytes(32).toString('hex');
  await banco.query('DELETE FROM sessao_web WHERE expira_em <= now() OR token_hash = $1',
    [anterior ? hashToken(anterior) : null]);
  await banco.query('INSERT INTO sessao_web VALUES ($1, $2, $3)',
    [hashToken(token), usuario.codigo, new Date(Date.now() + duracao)]);
  res.cookie(cookie, token, { ...opcoes, maxAge: duracao }).sendStatus(204);
});

router.get('/sessao', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const token = tokenDaSessao(req);
  if (!banco || !token) throw new ErroHttp(401, 'Entre na sua conta.');
  const { rows: [usuario] } = await banco.query<{ Nome: string; Papel: string }>(
    `SELECT u.nome AS "Nome", CASE WHEN EXISTS (SELECT 1 FROM administrador a WHERE a.codigo = u.codigo) THEN 'Administrador' WHEN EXISTS (SELECT 1 FROM secretario t WHERE t.codigo = u.codigo) THEN 'Secretário' WHEN EXISTS (SELECT 1 FROM medico m WHERE m.codigo = u.codigo) THEN 'Médico' ELSE 'Paciente' END AS "Papel" FROM sessao_web s JOIN usuario u ON u.codigo = s.codusuario WHERE s.token_hash = $1 AND s.expira_em > now() AND u.ativo`,
    [hashToken(token)],
  );
  if (!usuario) throw new ErroHttp(401, 'Entre na sua conta.');
  res.json(usuario);
});

router.post('/logout', async (req, res) => {
  const token = tokenDaSessao(req);
  if (banco && token) await banco.query('DELETE FROM sessao_web WHERE token_hash = $1', [hashToken(token)]);
  res.clearCookie(cookie, opcoes).sendStatus(204);
});

export default router;

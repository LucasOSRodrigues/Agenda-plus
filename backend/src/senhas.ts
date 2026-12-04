// A senha nunca é guardada em texto puro: só o hash (formato "sal:hash")
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export function gerarHashSenha(senha: string): string {
  const sal = randomBytes(16).toString('hex');
  return `${sal}:${scryptSync(senha, sal, 64).toString('hex')}`;
}

export function verificarSenha(senha: string, hash: string): boolean {
  const partes = /^([a-f0-9]{32}):([a-f0-9]{128})$/.exec(hash);
  if (!partes) return false;
  return timingSafeEqual(scryptSync(senha, partes[1], 64), Buffer.from(partes[2], 'hex'));
}

import multer from 'multer';
import { ErroHttp } from './erros.js';

const tiposPermitidos = new Set(['application/pdf', 'image/jpeg', 'image/png']);

export const uploadReceita = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
  fileFilter: (_req, file, cb) => {
    if (!tiposPermitidos.has(file.mimetype)) {
      cb(new ErroHttp(400, 'A receita deve ser um arquivo PDF, JPG ou PNG.') as unknown as Error);
      return;
    }
    cb(null, true);
  },
});

// Tipo real do arquivo, pelos primeiros bytes. O tipo informado pelo navegador
// pode ser qualquer coisa, então a receita só é aceita se o conteúdo for mesmo PDF, PNG ou JPG
export function tipoDaReceita(arquivo: Buffer): 'application/pdf' | 'image/png' | 'image/jpeg' | undefined {
  if (arquivo.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
  if (arquivo.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (arquivo.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg';
  return undefined;
}

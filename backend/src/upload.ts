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
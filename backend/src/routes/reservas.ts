import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { banco } from '../database.js';
import { ErroHttp } from '../erros.js';
import { exigirSessao } from './sessao.js';
import {
  listarMedicamentosDisponiveis,
  listarReservasDoPaciente,
  solicitarReservaMedicamento,
} from '../services/reservas.js';
import { tipoDaReceita, uploadReceita } from '../upload.js';
import { dataDeHoje, dataValida } from '../validacoes.js';

function processarUploadReceita(req: Request, res: Response, next: NextFunction): void {
  uploadReceita.single('receita')(req, res, (erro: unknown) => {
    if (!erro) {
      next();
      return;
    }
    if (erro instanceof multer.MulterError) {
      if (erro.code === 'LIMIT_FILE_SIZE') {
        next(new ErroHttp(400, 'O arquivo da receita deve ter no máximo 5 MB.'));
        return;
      }
      next(new ErroHttp(400, `Erro no envio da receita: ${erro.message}`));
      return;
    }
    next(erro);
  });
}

export const rotasReservas = Router();

rotasReservas.use(['/medicamentos', '/reservas'], (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

// GET /medicamentos?cnpj=...
rotasReservas.get('/medicamentos', async (req, res, next) => {
  try {
    const cnpj =
      typeof req.query.cnpj === 'string' && req.query.cnpj.trim() !== ''
        ? req.query.cnpj.trim()
        : undefined;

    const medicamentos = await listarMedicamentosDisponiveis(cnpj);
    res.json(medicamentos);
  } catch (erro) {
    next(erro);
  }
});

// GET /reservas
rotasReservas.get('/reservas', async (req, res, next) => {
  try {
    const codigoPaciente = banco ? await exigirSessao(req, 'paciente') : 1;
    const reservas = await listarReservasDoPaciente(codigoPaciente);
    res.json(reservas);
  } catch (erro) {
    next(erro);
  }
});

// POST /reservas
rotasReservas.post('/reservas', processarUploadReceita, async (req, res, next) => {
  try {
    const codigoPaciente = banco ? await exigirSessao(req, 'paciente') : 1;

    const cnpj = typeof req.body?.CNPJ === 'string' ? req.body.CNPJ.trim() : '';
    const codigoMedicamento = Number(req.body?.CodigoMedicamento);
    const quantidadeSolicitada = Number(req.body?.QuantidadeSolicitada);
    const dataValidadeReceita =
      typeof req.body?.DataValidadeReceita === 'string' && req.body.DataValidadeReceita.trim() !== ''
        ? req.body.DataValidadeReceita.trim()
        : undefined;

    if (!cnpj || !Number.isInteger(codigoMedicamento) || codigoMedicamento <= 0) {
      throw new ErroHttp(400, 'Informe a clínica e o medicamento válidos para a reserva.');
    }

    if (!Number.isInteger(quantidadeSolicitada) || quantidadeSolicitada <= 0) {
      throw new ErroHttp(400, 'Informe uma quantidade solicitada válida.');
    }

    if (dataValidadeReceita && !dataValida(dataValidadeReceita)) {
      throw new ErroHttp(400, 'A data de validade da receita deve ser uma data válida (AAAA-MM-DD).');
    }
    if (dataValidadeReceita && dataValidadeReceita < dataDeHoje()) {
      throw new ErroHttp(400, 'A receita está vencida. Envie uma receita dentro da validade.');
    }
    if (req.file && !tipoDaReceita(req.file.buffer)) {
      throw new ErroHttp(400, 'A receita deve ser um arquivo PDF, JPG ou PNG.');
    }

    const reserva = await solicitarReservaMedicamento(
      {
        Clinica: { CNPJ: cnpj },
        Medicamento: { Código: codigoMedicamento },
        QuantidadeSolicitada: quantidadeSolicitada,
        DataValidadeReceita: dataValidadeReceita,
      },
      codigoPaciente,
      req.file?.buffer,
    );

    res.status(201).json(reserva);
  } catch (erro) {
    next(erro);
  }
});
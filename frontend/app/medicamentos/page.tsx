'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { Clinica, MedicamentoDisponivel, ReservaDetalhada } from '@shared/agenda';
import Cabecalho from '../componentes/cabecalho';
import {
  listarClinicasDisponiveis,
  listarMedicamentosDisponiveis,
  listarMinhasReservas,
  solicitarReservaMedicamento,
} from '../../services/reservas';
import estilos from './medicamentos.module.css';

export default function PaginaMedicamentos() {
  const [clinicas, setClinicas] = useState<Clinica[]>([]);
  const [medicamentos, setMedicamentos] = useState<MedicamentoDisponivel[]>([]);
  const [reservas, setReservas] = useState<ReservaDetalhada[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [enviando, setEnviando] = useState(false);

  const [filtroClinica, setFiltroClinica] = useState('');
  const [buscaNome, setBuscaNome] = useState('');

  const [selecionado, setSelecionado] = useState<MedicamentoDisponivel | null>(null);
  const [quantidade, setQuantidade] = useState(1);
  const [dataValidadeReceita, setDataValidadeReceita] = useState('');
  const [arquivoReceita, setArquivoReceita] = useState<File | null>(null);

  const [mensagemErro, setMensagemErro] = useState<string | null>(null);
  const [mensagemSucesso, setMensagemSucesso] = useState<string | null>(null);

  async function carregarDados() {
    setCarregando(true);
    setMensagemErro(null);
    try {
      const [listaClinicas, listaMedicamentos, listaReservas] = await Promise.all([
        listarClinicasDisponiveis(),
        listarMedicamentosDisponiveis(),
        listarMinhasReservas(),
      ]);
      setClinicas(listaClinicas);
      setMedicamentos(listaMedicamentos);
      setReservas(listaReservas);
    } catch (erro) {
      setMensagemErro(
        erro instanceof Error ? erro.message : 'Erro ao carregar medicamentos e reservas.',
      );
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    void carregarDados();
  }, []);

  const medicamentosFiltrados = useMemo(() => {
    return medicamentos.filter((item) => {
      const passaClinica = !filtroClinica || item.Clinica.CNPJ === filtroClinica;
      const passaNome =
        !buscaNome.trim() ||
        item.Nome.toLowerCase().includes(buscaNome.trim().toLowerCase());
      return passaClinica && passaNome && item.Quantidade > 0;
    });
  }, [medicamentos, filtroClinica, buscaNome]);

  function abrirFormularioReserva(item: MedicamentoDisponivel) {
    setSelecionado(item);
    setQuantidade(1);
    setDataValidadeReceita('');
    setArquivoReceita(null);
    setMensagemErro(null);
    setMensagemSucesso(null);
  }

  function cancelarSelecao() {
    setSelecionado(null);
    setArquivoReceita(null);
    setDataValidadeReceita('');
  }

  const faltaReceitaObrigatoria = Boolean(selecionado?.ExigeReceita && !arquivoReceita);

  async function handleConfirmarReserva(evento: FormEvent) {
    evento.preventDefault();
    if (!selecionado) return;

    if (selecionado.ExigeReceita && !arquivoReceita) {
      setMensagemErro('Este medicamento exige o envio da receita médica para concluir a reserva.');
      return;
    }

    setEnviando(true);
    setMensagemErro(null);
    setMensagemSucesso(null);

    try {
      const novaReserva = await solicitarReservaMedicamento(
        {
          Clinica: { CNPJ: selecionado.Clinica.CNPJ },
          Medicamento: { Código: selecionado.Código },
          QuantidadeSolicitada: quantidade,
          DataValidadeReceita: dataValidadeReceita || undefined,
        },
        arquivoReceita,
      );

      setReservas((anteriores) => [novaReserva, ...anteriores]);
      setMensagemSucesso(
        `Reserva #${novaReserva.Número} de ${selecionado.Nome} enviada com status "Pendente".`,
      );
      cancelarSelecao();
      await carregarDados();
    } catch (erro) {
      setMensagemErro(
        erro instanceof Error ? erro.message : 'Não foi possível registrar a reserva.',
      );
    } finally {
      setEnviando(false);
    }
  }

  function classeStatus(status: ReservaDetalhada['Status']) {
    if (status === 'Confirmada') return estilos.badgeConfirmada;
    if (status === 'Recusada') return estilos.badgeRecusada;
    return estilos.badgePendente;
  }

  return (
    <>
      <Cabecalho area="paciente" />
      <main className={estilos.container}>
        <header className={estilos.cabecalhoPagina}>
          <div>
            <h1 className={estilos.titulo}>Reserva de Medicamentos</h1>
            <p className={estilos.subtitulo}>
              Consulte os medicamentos em estoque nas clínicas e envie sua solicitação de reserva.
            </p>
          </div>
        </header>

        {mensagemErro && <div className={estilos.alertaErro}>{mensagemErro}</div>}
        {mensagemSucesso && <div className={estilos.alertaSucesso}>{mensagemSucesso}</div>}

        <section className={estilos.filtros} aria-label="Filtros de medicamentos">
          <div className={estilos.campoGrupo}>
            <label htmlFor="filtro-clinica" className={estilos.rotulo}>
              Clínica
            </label>
            <select
              id="filtro-clinica"
              className={estilos.select}
              value={filtroClinica}
              onChange={(e) => setFiltroClinica(e.target.value)}
            >
              <option value="">Todas as clínicas</option>
              {clinicas.map((clinica) => (
                <option key={clinica.CNPJ} value={clinica.CNPJ}>
                  {clinica.Nome}
                </option>
              ))}
            </select>
          </div>

          <div className={estilos.campoGrupo}>
            <label htmlFor="busca-medicamento" className={estilos.rotulo}>
              Buscar medicamento
            </label>
            <input
              id="busca-medicamento"
              type="text"
              className={estilos.input}
              placeholder="Ex.: Amoxicilina, Dipirona..."
              value={buscaNome}
              onChange={(e) => setBuscaNome(e.target.value)}
            />
          </div>
        </section>

        <div className={estilos.gridConteudo}>
          <section>
            <h2 className={estilos.secaoTitulo}>Medicamentos disponíveis</h2>

            {carregando ? (
              <div className={estilos.vazio}>Carregando medicamentos disponíveis...</div>
            ) : medicamentosFiltrados.length === 0 ? (
              <div className={estilos.vazio}>
                Nenhum medicamento disponível em estoque para os filtros selecionados.
              </div>
            ) : (
              <div className={estilos.listaCards}>
                {medicamentosFiltrados.map((item) => {
                  const estaSelecionado =
                    selecionado?.Código === item.Código &&
                    selecionado?.Clinica.CNPJ === item.Clinica.CNPJ;

                  return (
                    <article
                      key={`${item.Clinica.CNPJ}-${item.Código}`}
                      className={`${estilos.card} ${
                        estaSelecionado ? estilos.cardSelecionado : ''
                      }`}
                    >
                      <div className={estilos.cardInfo}>
                        <div className={estilos.cardTituloLinha}>
                          <span className={estilos.nomeMedicamento}>
                            {item.Nome} ({item.Dosagem} mg)
                          </span>
                          <span
                            className={`${estilos.badge} ${
                              item.ExigeReceita
                                ? estilos.badgeReceitaObrigatoria
                                : estilos.badgeSemReceita
                            }`}
                          >
                            {item.ExigeReceita ? 'Receita obrigatória' : 'Sem receita'}
                          </span>
                        </div>
                        <span className={estilos.detalheTexto}>
                          Clínica: <strong>{item.Clinica.Nome}</strong>
                        </span>
                        <span className={estilos.detalheTexto}>
                          Estoque atual: <strong>{item.Quantidade}</strong> unidade(s)
                        </span>
                      </div>

                      <button
                        type="button"
                        className={estilos.botaoPrimario}
                        onClick={() => abrirFormularioReserva(item)}
                      >
                        {estaSelecionado ? 'Selecionado' : 'Reservar'}
                      </button>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          <aside>
            <h2 className={estilos.secaoTitulo}>Solicitar reserva</h2>

            {!selecionado ? (
              <div className={estilos.vazio}>
                Selecione um medicamento ao lado para preencher a quantidade e anexar a receita, se
                necessário.
              </div>
            ) : (
              <form className={estilos.painelReserva} onSubmit={handleConfirmarReserva}>
                <div>
                  <div className={estilos.nomeMedicamento}>
                    {selecionado.Nome} ({selecionado.Dosagem} mg)
                  </div>
                  <div className={estilos.detalheTexto}>{selecionado.Clinica.Nome}</div>
                </div>

                <div className={estilos.campoGrupo}>
                  <label htmlFor="quantidade-reserva" className={estilos.rotulo}>
                    Quantidade desejada (máx. {selecionado.Quantidade})
                  </label>
                  <input
                    id="quantidade-reserva"
                    type="number"
                    min={1}
                    max={selecionado.Quantidade}
                    required
                    className={estilos.input}
                    value={quantidade}
                    onChange={(e) => setQuantidade(Number(e.target.value))}
                  />
                </div>

                <div className={estilos.campoGrupo}>
                  <label htmlFor="arquivo-receita" className={estilos.rotulo}>
                    Receita médica (PDF, JPG ou PNG){' '}
                    {selecionado.ExigeReceita ? '*' : '(opcional)'}
                  </label>
                  <input
                    id="arquivo-receita"
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                    required={selecionado.ExigeReceita}
                    className={estilos.input}
                    onChange={(e) => setArquivoReceita(e.target.files?.[0] ?? null)}
                  />
                  {selecionado.ExigeReceita && (
                    <span className={estilos.detalheTexto}>
                      Obrigatório anexar a receita para enviar esta solicitação.
                    </span>
                  )}
                </div>

                {arquivoReceita && (
                  <div className={estilos.campoGrupo}>
                    <label htmlFor="validade-receita" className={estilos.rotulo}>
                      Data de validade da receita (opcional)
                    </label>
                    <input
                      id="validade-receita"
                      type="date"
                      className={estilos.input}
                      value={dataValidadeReceita}
                      onChange={(e) => setDataValidadeReceita(e.target.value)}
                    />
                  </div>
                )}

                <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.5rem' }}>
                  <button
                    type="submit"
                    className={estilos.botaoPrimario}
                    disabled={enviando || faltaReceitaObrigatoria || quantidade < 1}
                  >
                    {enviando ? 'Enviando...' : 'Confirmar Reserva'}
                  </button>
                  <button
                    type="button"
                    className={estilos.botaoSecundario}
                    onClick={cancelarSelecao}
                    disabled={enviando}
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            )}
          </aside>
        </div>

        <section>
          <h2 className={estilos.secaoTitulo}>Minhas Reservas</h2>

          {reservas.length === 0 ? (
            <div className={estilos.vazio}>Você ainda não realizou nenhuma reserva de medicamento.</div>
          ) : (
            <div className={estilos.tabelaWrapper}>
              <table className={estilos.tabela}>
                <thead>
                  <tr>
                    <th>Nº</th>
                    <th>Medicamento</th>
                    <th>Clínica</th>
                    <th>Qtd.</th>
                    <th>Data</th>
                    <th>Receita</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {reservas.map((reserva) => (
                    <tr key={reserva.Número}>
                      <td>#{reserva.Número}</td>
                      <td>
                        {reserva.Medicamento.Nome} ({reserva.Medicamento.Dosagem} mg)
                      </td>
                      <td>{reserva.Clinica.Nome}</td>
                      <td>{reserva.QuantidadeSolicitada}</td>
                      <td>{reserva.DataReserva}</td>
                      <td>{reserva.PossuiReceita ? 'Anexada' : 'Não exigida'}</td>
                      <td>
                        <span className={`${estilos.badge} ${classeStatus(reserva.Status)}`}>
                          {reserva.Status === 'Confirmada' ? 'Aprovada' : reserva.Status}
                        </span>
                        {reserva.Status === 'Recusada' && reserva.Justificativa && (
                          <div className={estilos.detalheTexto}>Motivo: {reserva.Justificativa}</div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </>
  );
}
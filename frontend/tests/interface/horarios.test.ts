// Testes de interface da tela de consulta de horários (história H03)
// Abrem o site no navegador com o Selenium e usam os filtros como um paciente
// Antes de rodar, o backend e o front-end precisam estar ligados

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { By, type WebDriver } from 'selenium-webdriver';
import type { HorarioDetalhado } from '@shared/agenda';
import {
  API,
  abrirNavegador,
  abrirTelaDeHorarios,
  buscarHorariosNaApi,
  colunaNaTela,
  diasAPartirDeHoje,
  escolherData,
  escolherOpcao,
  esperarTotal,
  horariosNaTela,
  resumirHorarios,
  textoDoTotal,
} from './ajudantes';

let navegador: WebDriver;
// Todos os horários disponíveis, sem filtro
let disponiveis: HorarioDetalhado[];

beforeAll(async () => {
  disponiveis = await buscarHorariosNaApi();
  if (disponiveis.length === 0) {
    throw new Error('A API não tem horários disponíveis. Os testes precisam de pelo menos um horário.');
  }
  navegador = await abrirNavegador();
});

afterAll(async () => {
  await navegador?.quit();
});

beforeEach(async () => {
  await abrirTelaDeHorarios(navegador);
});

describe('tela de consulta de horários', () => {
  it('abre com o título e os filtros de clínica, especialidade e data', async () => {
    expect(await navegador.findElement(By.css('h1')).getText()).toBe('Horários disponíveis');
    expect(await navegador.findElement(By.css('label[for="filtro-clinica"]')).getText()).toBe('Clínica');
    expect(await navegador.findElement(By.css('label[for="filtro-especialidade"]')).getText()).toBe('Especialidade');
    expect(await navegador.findElement(By.css('label[for="filtro-data"]')).getText()).toBe('Data');
  });

  it('mostra os horários disponíveis, na ordem de data, hora e médico', async () => {
    await esperarTotal(navegador, disponiveis.length);

    expect(await navegador.findElement(By.css('p.form-message')).getText()).toBe(textoDoTotal(disponiveis.length));
    expect(await horariosNaTela(navegador)).toEqual(resumirHorarios(disponiveis));
  });

  it('mostra em cada dia a quantidade de horários listados', async () => {
    await esperarTotal(navegador, disponiveis.length);

    for (const dia of await navegador.findElements(By.css('section[aria-labelledby^="dia-"]'))) {
      const linhas = await dia.findElements(By.css('li'));
      const quantidade = await dia.findElement(By.css('h3 + span')).getText();
      expect(quantidade).toBe(`${linhas.length} ${linhas.length === 1 ? 'horário' : 'horários'}`);
    }
  });

  it('não mostra horários bloqueados nem reservados', async (contexto) => {
    // Essa lista tem todos os status, mas com PostgreSQL exige login da secretaria
    // Por isso o teste só roda com os dados fictícios do backend
    const resposta = await fetch(`${API}/gerenciamento/horarios`);
    if (!resposta.ok) contexto.skip();

    const todos: HorarioDetalhado[] = await resposta.json();
    const ocupados = todos.filter((horario) => horario.Status !== 'Liberado');
    expect(ocupados.length).toBeGreaterThan(0);

    await esperarTotal(navegador, disponiveis.length);
    const naTela = await horariosNaTela(navegador);
    for (const ocupado of resumirHorarios(ocupados)) {
      expect(naTela).not.toContain(ocupado);
    }
  });
});

describe('filtros', () => {
  it('filtra pela especialidade', async () => {
    const especialidade = disponiveis[0].Médico.Especialidade;
    const esperados = await buscarHorariosNaApi({ Especialidade: especialidade });

    await escolherOpcao(navegador, 'filtro-especialidade', especialidade);
    await esperarTotal(navegador, esperados.length);

    expect(await horariosNaTela(navegador)).toEqual(resumirHorarios(esperados));
    for (const texto of await colunaNaTela(navegador, 'especialidade')) {
      expect(texto).toBe(especialidade);
    }
  });

  it('filtra pela clínica', async () => {
    const clinica = disponiveis[0].Clinica;
    const esperados = await buscarHorariosNaApi({ CNPJ: clinica.CNPJ });

    await escolherOpcao(navegador, 'filtro-clinica', clinica.Nome);
    await esperarTotal(navegador, esperados.length);

    expect(await horariosNaTela(navegador)).toEqual(resumirHorarios(esperados));
    for (const texto of await colunaNaTela(navegador, 'clinica')) {
      expect(texto).toBe(clinica.Nome);
    }
  });

  it('filtra pela data', async () => {
    const data = disponiveis[0].Data;
    const esperados = await buscarHorariosNaApi({ Data: data });

    await escolherData(navegador, data);
    await esperarTotal(navegador, esperados.length);

    const dias = await navegador.findElements(By.css('section[aria-labelledby^="dia-"]'));
    expect(dias).toHaveLength(1);
    expect(await dias[0].getAttribute('aria-labelledby')).toBe(`dia-${data}`);
    expect(await horariosNaTela(navegador)).toEqual(resumirHorarios(esperados));
  });

  it('mostra uma mensagem quando não há horários para os filtros escolhidos', async () => {
    // Daqui a um ano não há horários cadastrados
    const data = diasAPartirDeHoje(365);
    expect(await buscarHorariosNaApi({ Data: data })).toHaveLength(0);

    await escolherData(navegador, data);
    await esperarTotal(navegador, 0);

    expect(await navegador.findElement(By.css('p.sem-horarios')).getText()).toBe(
      'Nenhum horário disponível para os filtros escolhidos. Tente outra clínica, especialidade ou data.',
    );
    expect(await horariosNaTela(navegador)).toEqual([]);
  });

  it('limpa os filtros e volta a mostrar todos os horários', async () => {
    const especialidade = disponiveis[0].Médico.Especialidade;
    await escolherOpcao(navegador, 'filtro-especialidade', especialidade);
    await esperarTotal(navegador, (await buscarHorariosNaApi({ Especialidade: especialidade })).length);

    await navegador.findElement(By.xpath('//button[normalize-space()="Limpar filtros"]')).click();
    await esperarTotal(navegador, disponiveis.length);

    expect(await navegador.findElement(By.id('filtro-especialidade')).getAttribute('value')).toBe('');
    expect(await navegador.findElements(By.xpath('//button[normalize-space()="Limpar filtros"]'))).toHaveLength(0);
  });

  it('não deixa escolher uma data que já passou', async () => {
    const campo = await navegador.findElement(By.id('filtro-data'));
    expect(await campo.getAttribute('min')).toBe(diasAPartirDeHoje(0));
  });
});

describe('tela responsiva', () => {
  it('não tem rolagem para os lados em uma tela pequena', async () => {
    const tamanhoOriginal = await navegador.manage().window().getRect();
    try {
      await navegador.manage().window().setRect({ width: 390, height: 844 });
      await abrirTelaDeHorarios(navegador);
      await esperarTotal(navegador, disponiveis.length);

      const sobra = await navegador.executeScript<number>(
        'return document.documentElement.scrollWidth - document.documentElement.clientWidth',
      );
      expect(sobra).toBe(0);
      expect(await navegador.findElement(By.css('section[aria-labelledby^="dia-"] li')).isDisplayed()).toBe(true);
    } finally {
      await navegador.manage().window().setRect(tamanhoOriginal);
    }
  });
});

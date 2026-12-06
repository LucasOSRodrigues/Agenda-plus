# Agenda+

Projeto da disciplina de Engenharia de Software 2, UFOP.

## Ideia geral

O Agenda+ é um sistema web que apoia o processo de marcação de consultas em clínicas e consultórios. O paciente consulta datas e horários disponíveis e envia solicitações de agendamento, além de poder reservar medicamentos disponíveis no estoque. A secretaria analisa, confirma ou recusa solicitações, organiza a agenda, disponibiliza novos horários e gerencia o estoque de medicamentos.

O objetivo é reduzir a dependência de ligações e mensagens manuais, para que a secretaria possa dar mais atenção a quem já está presente na clínica.

## Descrição geral do sistema

O sistema é dividido em quatro portais:

- **Portal do Paciente:** visualiza horários disponíveis, solicita agendamentos, acompanha o status dos pedidos (pendente, confirmado ou recusado) e reserva medicamentos, anexando receita quando necessário.
- **Portal da Secretária:** gerencia solicitações de agendamento, disponibilidade de horários, estoque de medicamentos e validação de receitas.
- **Portal do Médico:** consulta sua agenda de atendimentos e as informações básicas dos pacientes vinculados.
- **Portal do Administrador:** cadastra e remove usuários internos, associa papéis e controla o acesso ao sistema.

**Serviços:** agendamento, gestão de atendimentos, gestão de medicamentos, autenticação e gestão de usuários.

## Tecnologias e estrutura inicial

- **Front-end:** Next.js com React e TypeScript.
- **Back-end:** Node.js com Express e TypeScript, em uma aplicação separada do front-end.

```text
frontend/   Front-end e seu package.json
backend/    Back-end e seu package.json
shared/     Tipos TypeScript compartilhados entre front-end e back-end
docs/       Documentação do projeto
```

Os tipos das entidades (Clinica, Medico, Horario, Solicitacao...) ficam em `shared/agenda.ts` e são importados nos dois projetos com `import type { ... } from '@shared/agenda'`. Esse arquivo só pode ter tipos, sem código que roda.

Para o desenvolvimento, é necessário ter npm e Node.js 22.9 ou superior instalados.

## Como rodar o back-end

Para habilitar cadastro e login do paciente, prepare o PostgreSQL conforme [a configuração do banco](backend/database/README.md).

```bash
cd backend
npm install
cp .env.example .env
npm run dev
```

O `npm run dev` roda o TypeScript direto com o `tsx` e reinicia a cada alteração. Para produção, use `npm run build` (gera o JavaScript em `dist/`) e depois `npm start`. Para só verificar os tipos, use `npm run typecheck`.

A API fica disponível em `http://localhost:3001`. Para testar, acesse `http://localhost:3001/health`, que deve responder `{"status":"ok"}`.

O arquivo `.env` guarda as configurações locais e não vai para o Git. Sem ele, o `npm run dev` falha com o erro `ENOENT`. Ao adicionar uma variável nova, inclua-a também no `.env.example`, sem valores reais de senhas ou chaves.

### Testes do back-end

Os testes usam o Vitest e ficam em `backend/tests/`, separados do código em `src/`. Não precisam do `.env` nem do servidor rodando:

```bash
cd backend
npm test
```

Para rodar os testes de novo a cada alteração salva, use `npm run test:watch`. Para ver a cobertura (quanto do código os testes executam), use `npm run test:coverage`.

- `tests/services/`: testes de unidade dos serviços.
- `tests/routes/`: testes de integração das rotas, que chamam a API sem ligar o servidor (supertest).
- `tests/fixtures/`: dados fixos que substituem os dados fictícios durante os testes (mock), para eles não dependerem da data de hoje nem quebrarem quando os dados fictícios mudarem.

### Rotas da API

Com o PostgreSQL configurado, cadastro, login, horários e solicitações usam o banco. O cadastro da equipe também usa o banco e exige sessão de administrador.

| Método | Rota | Descrição |
| --- | --- | --- |
| GET | `/gerenciamento/horarios` | Todos os horários para gerenciamento, incluindo liberados, bloqueados e reservados |
| POST | `/gerenciamento/horarios` | Cadastra um horário bloqueado. Corpo: `{ "Médico": { "Código": 1 }, "Clinica": { "CNPJ": "..." }, "Data": "AAAA-MM-DD", "HoraInicio": "HH:MM", "HoraFim": "HH:MM" }` |
| PATCH | `/gerenciamento/horarios/status` | Libera ou bloqueia um horário. Corpo: `{ "Médico": { "Código": 1 }, "Data": "AAAA-MM-DD", "HoraInicio": "HH:MM", "Status": "Liberado" }` |
| GET | `/horarios?CNPJ=&Especialidade=&Data=` | Horários disponíveis (filtros opcionais, `Data` em AAAA-MM-DD) |
| GET | `/clinicas` | Opções do filtro de clínica |
| GET | `/medicos` | Opções do campo de médico no cadastro de horários |
| GET | `/especialidades` | Opções do filtro de especialidade |
| POST | `/pacientes` | Cadastra um paciente (H02). Corpo: `{ "Nome": "...", "CPF": "11 números", "E-mail": "...", "Telefone": "DDD + número", "DataNascimento": "AAAA-MM-DD", "Senha": "mín. 8 caracteres" }`. Responde 201 sem a senha; 400 (dados inválidos) ou 409 (CPF/e-mail já cadastrado) |
| POST | `/equipe` | Cadastra um médico ou secretário (H14). Corpo: `{ "Papel": "Médico" ou "Secretário", "Nome": "...", "CPF": "11 números", "E-mail": "...", "Telefone": "DDD + número", "Senha": "mín. 8 caracteres" }`. Para médico, também `"CRM"` (números), `"UFCRM"` (ex.: `"MG"`) e `"Especialidade"`. Responde 201 sem a senha; 400 (dados inválidos) ou 409 (CPF, e-mail ou CRM já cadastrado). O médico cadastrado passa a aparecer em `/medicos`. Com PostgreSQL configurado, exige sessão de administrador e recebe DataNascimento, mais Salario para secretário |
| GET | `/medico/agenda?Data=` | Atendimentos confirmados do médico logado (H12), com o nome do paciente. `Data` (AAAA-MM-DD) opcional; sem ela, devolve os de hoje em diante. Exige login de médico |
| GET | `/medico/pacientes/:codigo` | Dados básicos do paciente (nome, data de nascimento, telefone, e-mail e CNS) (H13). Só para pacientes com atendimento confirmado com o médico logado; os outros respondem 404 |
| GET | `/solicitacoes` | Solicitações do paciente logado |
| GET | `/solicitacoes/chaves` | Chaves (`Médico-Data-HoraInicio`) dos horários já solicitados |
| POST | `/solicitacoes` | Cria uma solicitação. Corpo: `{ "Médico": { "Código": 1 }, "Data": "AAAA-MM-DD", "HoraInicio": "HH:MM" }` |
| DELETE | `/solicitacoes/:codigo` | Cancela uma solicitação pendente |
| GET | `/gerenciamento/solicitacoes?Status=` | Solicitações de todos os pacientes para a secretária, com o nome do paciente (H08). `Status` opcional: `Pendente`, `Confirmada` ou `Recusada` |
| PATCH | `/gerenciamento/solicitacoes/:codigo` | A secretária confirma ou recusa uma solicitação pendente (H08). Corpo: `{ "Status": "Confirmada" }` ou `{ "Status": "Recusada", "Justificativa": "..." }`. Confirmar reserva o horário e recusa as outras solicitações pendentes dele. Responde 400 (recusa sem justificativa), 404 ou 409 (já decidida, horário bloqueado, reservado ou que já passou). Com PostgreSQL configurado, exige login da secretaria |

| GET | `/gerenciamento/estoque?CNPJ=` | Estoque de todas as clínicas para a secretária (H11), inclusive itens zerados, com `QuantidadePendente` (unidades em reservas pendentes). `CNPJ` opcional |
| PATCH | `/gerenciamento/estoque` | Define a quantidade em estoque (H11). Corpo: `{ "Clinica": { "CNPJ": "..." }, "Medicamento": { "Código": 1 }, "Quantidade": 20 }` |
| POST | `/gerenciamento/medicamentos` | Cadastra um medicamento no estoque de uma clínica (H11). Corpo: `{ "Nome": "...", "Dosagem": 500, "ExigeReceita": true, "Clinica": { "CNPJ": "..." }, "Quantidade": 20 }`. Medicamento com o mesmo nome e dosagem é reaproveitado. Responde 409 se ele já estiver no estoque da clínica |
| GET | `/gerenciamento/reservas?Status=` | Reservas de todos os pacientes, com o nome do paciente e a validade da receita (H11). `Status` opcional: `Pendente`, `Confirmada` ou `Recusada` |
| GET | `/gerenciamento/reservas/:numero/receita` | Abre a receita anexada (PDF, JPG ou PNG) |
| PATCH | `/gerenciamento/reservas/:numero` | Aprova ou recusa uma reserva pendente (H11). Corpo: `{ "Status": "Confirmada" }` ou `{ "Status": "Recusada", "Justificativa": "..." }`. Aprovar dá baixa no estoque. Responde 409 se a reserva já foi avaliada, se falta estoque, ou se a receita exigida não foi anexada ou está vencida |

As rotas de `/gerenciamento/estoque`, `/gerenciamento/medicamentos` e `/gerenciamento/reservas` exigem PostgreSQL e login da secretaria.

Os erros voltam no formato `{ "erro": "mensagem" }`, com status 400 (dados inválidos), 404 (não encontrado) ou 409 (regra de negócio, ex.: horário indisponível).

## Como rodar o front-end

Com o back-end já rodando, em outro terminal:

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

O site fica disponível em `http://localhost:3000`. A variável `NEXT_PUBLIC_API_URL` do `.env` indica onde está a API (padrão `http://localhost:3001`). Se mudar a porta do back-end, atualize essa variável e o `FRONTEND_URL` do back-end.

A tela de cadastro da equipe fica em `http://localhost:3000/administracao/equipe` (com PostgreSQL configurado, exige login de administrador).

A tela de medicamentos da secretaria (cadastro, estoque e avaliação das reservas, H11) fica em `http://localhost:3000/gerenciamento/medicamentos` e exige login da secretaria.

A tela em que a secretária confirma ou recusa as solicitações fica em `http://localhost:3000/gerenciamento/solicitacoes`, com link a partir do gerenciamento de horários (com PostgreSQL configurado, exige login da secretaria).

A agenda do médico (H12), com os dados básicos de cada paciente (H13), fica em `http://localhost:3000/medico/agenda` e exige login de médico. A conta de teste de médico está em `backend/database/contas-de-teste.ts`.

As chamadas à API ficam em `frontend/services/`, e os caminhos ficam em `frontend/services/rotas.ts`. As páginas só usam as funções dos services.

### Testes de interface

Os testes de interface usam o Selenium para abrir o site no navegador e usar as telas como um usuário. Eles ficam em `frontend/tests/interface/` e precisam do back-end e do front-end rodando. Em outro terminal:

```bash
cd frontend
npm run test:interface
```

Os testes abrem no navegador padrão do computador, se ele for Chrome, Edge ou Firefox. Com outro navegador padrão, eles usam o Chrome. Na primeira execução, o Selenium baixa sozinho o driver do navegador. Para ver o navegador abrindo durante os testes, use `npm run test:interface:mostrar`.

Com o PostgreSQL, o teste de horários bloqueados e reservados é pulado, porque a lista com todos os status exige login da secretaria.

## Quadro Kanban

(https://github.com/users/LucasOSRodrigues/projects/5)

## Integrantes

- Arthur Mendes Torres
- Felipe Guedes
- Guilherme Nogueira Zanon
- João Lucas Oliveira Silva Rodrigues
- Luiz Fernando
- Pedro Vitor
- Rafael Granato
- Thiago Linhares Lage

# Agenda+ — Integração com PostgreSQL

## O que foi feito

- Configuração da conexão local com PostgreSQL via `DATABASE_URL` em `backend/.env`. Cada integrante configura suas próprias credenciais. O arquivo local fica fora do Git.
- Cadastro de pacientes e autenticação por CPF e senha, com senha armazenada como hash scrypt. Login, consulta de sessão e logout usam a tabela `sessao_web`.
- Consulta de clínicas, médicos, especialidades e horários a partir do PostgreSQL. A secretaria pode cadastrar, liberar e bloquear horários.
- Solicitações vinculadas ao paciente autenticado, com listagem e cancelamento de pedidos pendentes. A secretaria pode confirmar ou recusar pedidos. A confirmação reserva o horário e recusa os pedidos concorrentes pendentes na mesma transação.
- Cadastro de médicos e secretários pelo administrador, com persistência em PostgreSQL. O formulário inclui data de nascimento e, para secretários, salário. O médico é vinculado à especialidade informada.
- Scripts SQL para preparar o esquema e as views, incluindo correção da codificação UTF-8. O procedimento de instalação está em `backend/database/README.md`.

## Dados de teste locais

| Perfil | Conta | CPF | Senha | Acesso |
| --- | --- | --- | --- | --- |
| Paciente | Junin Picanha | `52998224725` | `12345678` | Login, horários e minhas solicitações |
| Secretaria | Secretaria de teste | `26629307305` | `WilA1xT01lj8_rlz80eIkrBB` | Login e gerenciamento de horários e solicitações |
| Administração | Administrador de teste | `65703238064` | `RrknJk9BwSQGDPPtCRGEgFo8` | Login e cadastro de equipe |
| Médico | Medico 1 | `12345678909` | `87654321` | Registro para cadastro de horários. O portal de login do médico ainda não foi implementado |

O script de demonstração também criou **Médico de teste**, **Clínica de teste** e um horário liberado. O médico do script foi criado sem CPF para login.

Para criar as mesmas contas em um PostgreSQL local, aplique as migrações e execute de dentro de `backend`:

```powershell
npx tsx --env-file=.env database/contas-de-teste.ts
```

O script preserva as contas já existentes e usa valores fictícios para campos auxiliares ao criar novos registros. As senhas desta tabela são exclusivas do ambiente local de teste. A senha do PostgreSQL fica no `backend/.env` de cada integrante.

## Validação

- Cadastro, login e logout do paciente confirmados no site.
- Horário consultado, pedido enviado e exibido como pendente. A secretaria confirmou a consulta. O paciente viu a confirmação, o horário saiu da lista de disponíveis e a consulta permaneceu salva após reiniciar o backend.
- Conta de administrador criada e cadastro de **Medico 1** confirmado pelo site. A exibição desse médico na lista de horários ainda precisa ser confirmada.
- Verificações de tipos do backend e do frontend concluídas. Os 29 testes de serviço passaram.
- A reserva de medicamentos permanece marcada como **Em breve**.

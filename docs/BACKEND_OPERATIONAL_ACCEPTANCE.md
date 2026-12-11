# Aceitação operacional final do backend — Etapa 37.3.3

## Escopo e ambiente

Esta aceitação verifica a fundação backend das Etapas 37.1–37.3.2. Não inclui frontend, timeline hierárquica, drag-and-drop, undo/redo ou autenticação definitiva.

Foram utilizados dados sintéticos e organizações isoladas. Os cenários distribuídos usaram o Compose `teamflow-saga`, Planning A/B, Project Service, Team Service, proxy de testes e PostgreSQL independente. O ambiente operacional `teamflow` não foi usado para inserir dados de aceitação.

## Testcontainers no Docker Desktop

A causa do erro `172.17.0.1:<porta> refused` foi o endereço anunciado pelo Testcontainers para um runner Maven executado em container. No Docker Desktop, esse endereço não era acessível a partir do runner. A solução reproduzível foi:

```bash
export TESTCONTAINERS_RYUK_DISABLED=true
export TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal
docker run --rm \
  -e TESTCONTAINERS_RYUK_DISABLED \
  -e TESTCONTAINERS_HOST_OVERRIDE \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -v "$PWD/backend/<service>:/build" -v "$HOME/.m2:/root/.m2" -w /build \
  maven:3.9.11-eclipse-temurin-21 mvn -B test -q
```

O override foi usado somente no runner efêmero. Os bancos foram PostgreSQL 16 criados pelo Testcontainers; não foi usado H2. Ryuk foi desabilitado apenas nesse processo porque o callback não era alcançável no Docker Desktop.

## Suítes Maven

| Serviço | Testes | Resultado |
|---|---:|---|
| Identity | 1 | 1 aprovado, 0 falhas, 0 erros |
| Team | 5 | 5 aprovados, 0 falhas, 0 erros |
| Project | 6 | 6 aprovados, 0 falhas, 0 erros |
| Planning | 49 | 49 aprovados, 0 falhas, 0 erros |

O Planning aplicou V1–V7; Team aplicou V1–V4; Project aplicou V1–V3. Avisos de Hikari/Surefire ocorreram no encerramento do PostgreSQL efêmero e não alteraram os resultados.

## Aceitação distribuída

A–I foram reexecutados em `tests/distributed/run-saga-acceptance.sh`; J–R em `tests/distributed/run-coordinated-acceptance.py`. Todos os 18 cenários foram aprovados. As evidências estão em `tests/distributed/results/operations.ndjson`, `coordinated-1796994648.ndjson` e execuções preservadas no mesmo diretório.

O cenário integrado `tests/distributed/run-operational-acceptance.py` foi aprovado no run `1796995639`:

| Dado | Observado |
|---|---:|
| Funcionários | 40 |
| Equipes | 8 |
| Projetos | 12 |
| Localidades | 4 |
| Alocações criadas | 8 |
| Transportes | 1 pendente convertido para 1 dia; 1 confirmado |
| Operações coordenadas | MOVE, RESIZE, UPDATE/localidade, substituição/remoção de participações, DELETE e RESTORE: HTTP 200 |
| Outra organização na timeline | 0 projetos |

## Benchmark do agregado

Endpoint real: `GET /planning/timeline?from=2031-02-01&to=2031-03-01`, cinco amostras, organização sintética `66666666-6666-4666-8666-666666666666`.

| Amostra | Tempo | Payload | Projetos | Equipes | Funcionários | Alocações | Transportes | Issues |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 644,50 ms | 84.784 bytes | 60 | 40 | 120 | 40 | 10 | 6 |
| 2 | 383,88 ms | 84.784 bytes | 60 | 40 | 120 | 40 | 10 | 6 |
| 3 | 206,60 ms | 84.784 bytes | 60 | 40 | 120 | 40 | 10 | 6 |
| 4 | 276,17 ms | 84.784 bytes | 60 | 40 | 120 | 40 | 10 | 6 |
| 5 | 231,01 ms | 84.784 bytes | 60 | 40 | 120 | 40 | 10 | 6 |

Média: **348,43 ms**. Memberships e indisponibilidades ainda usam chamadas individuais conforme os contratos atuais.

## Matriz R01–R22 e DT01–DT08

| Decisão | Evidência principal | Estado |
|---|---|---|
| R01 | Edição coordenada; J–R | Implementado e validado |
| R02 | Menus rápidos | Reservado para frontend |
| R03 | `POST /planning/projects` | Implementado e validado |
| R04 | Propostas preservadas na transição | Parcial; 37.4 |
| R05 | Participações com períodos próprios | Implementado e validado |
| R06 | MOVE/RESIZE | Implementado e validado |
| R07–R08 | Resolução assistida e painel | Reservado |
| R09 | Estado persistente e recuperação | Implementado e validado |
| R10–R12 | Histórico visual, navegação e hierarquia | Reservado |
| R13 | Projetos sem recursos | Implementado; pendência |
| R14 | DELETE/RESTORE lógico | Implementado e validado |
| R15 | Seleção múltipla | Reservado |
| R16 | Transportes manuais | Parcial; sem duração automática |
| R17–R19 | Animações, toolbar e autenticação | Reservado/futuro |
| R20 | Conflitos persistidos sem compensação | Implementado e validado |
| R21–R22 | Microsserviços e migração incremental | Implementado e validado |
| DT01 | `INHERITED`/`CUSTOM` | Implementado e validado |
| DT02 | Saga REST durável | Implementado e validado A–R |
| DT03–DT05 | Histórico de propostas, `fixed`, ator técnico | Implementado como transição |
| DT06 | Horizonte assistivo | Reservado |
| DT07 | Uma operação lógica por intenção | Implementado e validado |
| DT08 | Idempotência, retry e recuperação | Implementado e validado |

## Limitações e veredito

Não há XA/2PC, mensageria, autenticação definitiva ou reconciliação automática de alterações externas independentes. Transportes não recebem duração estimada automaticamente. Essas limitações estão reservadas ao roadmap e não invalidaram os cenários aceitos.

**Veredito: APTO para a Etapa 37.4.** Não foram identificados defeitos críticos nos fluxos backend necessários à transição do frontend.

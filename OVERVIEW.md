# CLI Chatbot with MCP — 전체 구조 및 프로세스 흐름도

## 디렉토리 구조

```
chatbot/
├── CLAUDE.md                  # Claude Code 설명서
├── OVERVIEW.md                # 이 파일 (구조 및 흐름 설명)
│
├── cli_project/               # 실습용 템플릿 (TODO 스텁 포함)
│   ├── main.py
│   ├── mcp_client.py          # TODO 구현 필요
│   ├── mcp_server.py          # TODO 구현 필요
│   ├── core/
│   │   ├── claude.py
│   │   ├── chat.py
│   │   ├── cli_chat.py
│   │   ├── cli.py
│   │   └── tools.py
│   └── pyproject.toml
│
├── cli_project_COMPLETE/      # 완성된 레퍼런스 구현
│   └── (cli_project와 동일 구조)
│
└── js_project/                # JavaScript 마이그레이션 버전
    ├── main.js
    ├── mcp_client.js
    ├── mcp_server.js
    └── core/
        ├── claude.js
        ├── chat.js
        ├── cli_chat.js
        ├── cli.js
        └── tools.js
```

---

## 핵심 컴포넌트 역할

| 파일 | 역할 |
|------|------|
| `main.py` | 앱 진입점. 환경 변수 로드, MCP 서버 subprocess 실행, 전체 초기화 |
| `core/claude.py` | Anthropic SDK 래퍼. API 호출 및 메시지 포맷 처리 |
| `core/chat.py` | 메시지 히스토리 관리 + tool-use 반복 루프 (기반 클래스) |
| `core/cli_chat.py` | `Chat` 확장. `@doc` 참조 및 `/command` 구문 전처리 |
| `core/cli.py` | `prompt_toolkit` UI. 탭 완성, 키 바인딩, 프롬프트 세션 |
| `core/tools.py` | `ToolManager`. 모든 MCP 클라이언트의 도구 집계 및 라우팅 |
| `mcp_client.py` | MCP `ClientSession` 래퍼. 도구/리소스/프롬프트 인터페이스 |
| `mcp_server.py` | FastMCP 서버. 문서 도구·리소스·프롬프트 정의 |

---

## 전체 프로세스 흐름도

### 1. 시작 (Startup)

```
main.py
  │
  ├─ .env 로드 (ANTHROPIC_API_KEY, CLAUDE_MODEL, USE_UV)
  │
  ├─ Claude(model) 생성
  │    └─ Anthropic SDK 클라이언트 초기화
  │
  ├─ MCPClient 생성 & 연결
  │    └─ subprocess로 mcp_server.py 실행 (stdio transport)
  │         ├─ ClientSession 초기화
  │         └─ MCP 핸드셰이크 완료
  │
  ├─ CliChat(doc_client, clients, claude_service) 생성
  │
  ├─ CliApp(chat) 생성
  │    ├─ UnifiedCompleter 초기화 (탭 완성)
  │    ├─ KeyBindings 설정 (/, @, space 트리거)
  │    └─ PromptSession 설정
  │
  └─ cli.initialize()
       ├─ refresh_resources() → MCP에서 문서 ID 목록 가져오기
       └─ refresh_prompts()  → MCP에서 프롬프트 목록 가져오기
```

---

### 2. 사용자 입력 처리 (Input Loop)

```
cli.run()
  │
  └─ [루프]
       │
       ├─ PromptSession.prompt_async("> ")
       │    ├─ "/" 입력 시 → /command 자동완성 (MCP 프롬프트 목록)
       │    └─ "@" 입력 시 → @doc 자동완성 (MCP 리소스 목록)
       │
       └─ agent.run(user_input)  →  [아래 3번으로]
```

---

### 3. 쿼리 처리 (CliChat._process_query)

```
CliChat.run(user_input)
  │
  └─ _process_query(query)
       │
       ├─ [/command 형식?] ──Yes──▶ _process_command()
       │                              └─ MCP get_prompt() 호출
       │                                   └─ 프롬프트 메시지를 히스토리에 추가
       │                                        └─ [4번 tool-use 루프로]
       │
       └─ [일반 쿼리] ──────────────▶ _extract_resources()
                                        ├─ @doc 멘션 파싱
                                        ├─ MCP read_resource()로 문서 내용 가져오기
                                        └─ <document> 태그로 컨텍스트 삽입
                                             └─ 완성된 프롬프트를 히스토리에 추가
                                                  └─ [4번 tool-use 루프로]
```

---

### 4. Tool-Use 루프 (Chat.run)

```
Chat.run()
  │
  └─ [루프]
       │
       ├─ ToolManager.get_all_tools(clients)
       │    └─ 모든 MCPClient에서 도구 목록 수집
       │
       ├─ Claude.chat(messages, tools=...)
       │    └─ Anthropic API 호출 (claude-sonnet 등)
       │
       ├─ [stop_reason == "tool_use"?]
       │    │
       │    ├─ Yes ──▶ ToolManager.execute_tool_requests()
       │    │            ├─ tool_use 블록 추출
       │    │            ├─ 해당 도구를 가진 MCPClient 탐색
       │    │            ├─ MCPClient.call_tool(name, input)
       │    │            │    └─ MCP 서버에서 실제 실행
       │    │            │         ├─ read_doc_contents → docs dict 조회
       │    │            │         └─ edit_document    → docs dict 수정
       │    │            └─ tool_result 메시지를 히스토리에 추가
       │    │                 └─ [루프 반복]
       │    │
       │    └─ No ───▶ 최종 텍스트 응답 반환
       │
       └─ print(response)
```

---

### 5. MCP 서버 내부 (mcp_server.py)

```
FastMCP 서버 (subprocess, stdio transport)
  │
  ├─ Tools (LLM이 호출 가능)
  │    ├─ read_doc_contents(doc_id)  → docs[doc_id] 반환
  │    └─ edit_document(doc_id, old_str, new_str)  → docs[doc_id] 수정
  │
  ├─ Resources (클라이언트가 직접 조회)
  │    ├─ docs://documents           → 문서 ID 목록 반환
  │    └─ docs://documents/{doc_id} → 특정 문서 내용 반환
  │
  └─ Prompts (명령어 템플릿)
       └─ format(doc_id)  → 마크다운 재포맷 지시 프롬프트 생성
```

---

## 전체 데이터 흐름 요약

```
사용자 입력
    │
    ▼
[CliApp] prompt_toolkit UI
    │  탭완성, 키바인딩
    ▼
[CliChat] 전처리
    │  @doc → 문서 내용 삽입
    │  /cmd → MCP 프롬프트 변환
    ▼
[Chat] tool-use 루프
    │
    ├──── [Claude API] ◀──────────────────────┐
    │         │                               │
    │    tool_use 요청                   tool_result
    │         │                               │
    └──── [ToolManager]                       │
               │                             │
               ▼                             │
          [MCPClient] ─── stdio ──▶ [mcp_server.py]
                                       (subprocess)
                                    문서 읽기/수정
    │
    ▼
최종 텍스트 응답 출력
```

---

## 환경 설정 (.env)

```env
ANTHROPIC_API_KEY="your-key"   # Anthropic API 인증 키
CLAUDE_MODEL="claude-sonnet-4-5"  # 사용할 Claude 모델
USE_UV=1                        # uv 패키지 매니저 사용 여부
```

## 실행 방법

```bash
cd cli_project_COMPLETE

# uv 사용 시
uv venv && source .venv/bin/activate
uv pip install -e .
uv run main.py

# pip 사용 시
python -m venv .venv && source .venv/bin/activate
pip install anthropic python-dotenv prompt-toolkit "mcp[cli]==1.8.0"
python main.py
```

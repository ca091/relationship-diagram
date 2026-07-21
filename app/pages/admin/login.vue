<script setup lang="ts">
import { ADMIN_WORKSPACE_PATH, safeAdminRedirect } from '~/features/admin/navigation'
import { authClient } from '~/lib/auth-client'

definePageMeta({ middleware: 'admin' })

const route = useRoute()
const email = ref('')
const password = ref('')
const isPending = ref(false)
const errorMessage = ref('')

async function signIn() {
  if (isPending.value) return

  isPending.value = true
  errorMessage.value = ''

  try {
    const result = await authClient.signIn.email({
      email: email.value,
      password: password.value
    })

    if (result.error) {
      errorMessage.value = result.error.status === 429
        ? '请求过于频繁，请稍后再试。'
        : '无法登录，请检查凭据后重试。'
      return
    }

    await navigateTo(safeAdminRedirect(route.query.redirect) ?? ADMIN_WORKSPACE_PATH)
  } catch {
    errorMessage.value = '无法登录，请检查凭据后重试。'
  } finally {
    isPending.value = false
  }
}
</script>

<template>
  <main class="archive-gate">
    <section class="archive-context" aria-labelledby="archive-title">
      <div class="archive-context__inner">
        <p class="archive-kicker">
          RELATIONSHIP ARCHIVE · RESTRICTED
        </p>
        <h1 id="archive-title">
          关系档案<br>受限入口
        </h1>
        <p class="archive-summary">
          进入作品关系档案，修订人物、阵营与连接记录。访问仅授予已登记的档案管理员。
        </p>

        <div class="access-link" aria-label="关系档案访问受限">
          <span class="access-link__node access-link__node--source" />
          <span class="access-link__line" />
          <span class="access-link__seal">
            <UIcon name="i-lucide-lock-keyhole" aria-hidden="true" />
            <span>受限</span>
          </span>
          <span class="access-link__node access-link__node--target" />
        </div>

        <dl class="archive-meta">
          <div>
            <dt>档案范围</dt>
            <dd>作品关系与版本记录</dd>
          </div>
          <div>
            <dt>访问级别</dt>
            <dd>单一管理员</dd>
          </div>
          <div>
            <dt>会话状态</dt>
            <dd>等待身份核验</dd>
          </div>
        </dl>
      </div>
    </section>

    <section class="login-sheet" aria-labelledby="login-title">
      <div class="login-sheet__inner">
        <p class="sheet-label">
          档案员核验
        </p>
        <h2 id="login-title">
          管理员登录
        </h2>
        <p class="sheet-intro">
          使用已登记的管理员凭据继续。
        </p>

        <form class="login-form" method="post" @submit.prevent="signIn">
          <label for="admin-email">邮箱</label>
          <input
            id="admin-email"
            v-model="email"
            name="email"
            type="email"
            autocomplete="username"
            inputmode="email"
            required
            autofocus
          >

          <label for="admin-password">密码</label>
          <input
            id="admin-password"
            v-model="password"
            name="password"
            type="password"
            autocomplete="current-password"
            required
          >

          <p v-if="errorMessage" class="form-error" role="alert">
            {{ errorMessage }}
          </p>

          <button type="submit" :disabled="isPending">
            <UIcon
              :name="isPending ? 'i-lucide-loader-circle' : 'i-lucide-log-in'"
              :class="{ 'is-spinning': isPending }"
              aria-hidden="true"
            />
            <span>{{ isPending ? '正在核验' : '进入关系档案' }}</span>
          </button>
        </form>

        <p class="security-note">
          未登记的访问请求不会获得档案内容。
        </p>
      </div>
    </section>
  </main>
</template>

<style scoped>
.archive-gate {
  --archive-ink: #172033;
  --archive-paper: #f7f9fc;
  --archive-sheet: #ffffff;
  --archive-rule: #cbd5e1;
  --archive-action: #2563eb;
  --archive-error: #b91c1c;
  min-height: 100vh;
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(390px, .85fr);
  color: var(--archive-ink);
  background: var(--archive-paper);
}

.archive-context,
.login-sheet {
  display: grid;
  align-items: center;
  min-width: 0;
}

.archive-context {
  position: relative;
  overflow: hidden;
  padding: clamp(3rem, 7vw, 7.5rem);
  border-right: 1px solid var(--archive-rule);
}

.archive-context__inner {
  width: min(100%, 660px);
}

.archive-kicker,
.sheet-label,
.archive-meta dt,
.security-note {
  margin: 0;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: .72rem;
  line-height: 1.5;
  letter-spacing: 0;
  text-transform: uppercase;
}

.archive-kicker,
.sheet-label {
  color: #475569;
}

h1,
h2 {
  font-family: Songti SC, STSong, Noto Serif CJK SC, serif;
  font-weight: 600;
  letter-spacing: 0;
}

h1 {
  margin: 1.25rem 0 1.5rem;
  max-width: 9ch;
  font-size: 5.5rem;
  line-height: .98;
}

.archive-summary {
  max-width: 35rem;
  margin: 0;
  color: #475569;
  font-size: 1rem;
  line-height: 1.85;
}

.access-link {
  position: relative;
  height: 88px;
  margin: 3rem 0 2.5rem;
}

.access-link__line {
  position: absolute;
  top: 43px;
  right: 12px;
  left: 12px;
  height: 1px;
  background: var(--archive-action);
}

.access-link__node {
  position: absolute;
  z-index: 1;
  top: 36px;
  width: 15px;
  height: 15px;
  border: 3px solid var(--archive-paper);
  border-radius: 50%;
  background: var(--archive-action);
  box-shadow: 0 0 0 1px var(--archive-action);
}

.access-link__node--source { left: 5px; }
.access-link__node--target { right: 5px; }

.access-link__seal {
  position: absolute;
  z-index: 2;
  top: 20px;
  left: 50%;
  display: inline-flex;
  align-items: center;
  gap: .45rem;
  min-height: 46px;
  padding: 0 .9rem;
  border: 1px solid var(--archive-ink);
  background: var(--archive-paper);
  transform: translateX(-50%);
  font-size: .78rem;
  font-weight: 700;
}

.access-link__seal span {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

.archive-meta {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  margin: 0;
  border-top: 1px solid var(--archive-rule);
}

.archive-meta div {
  min-width: 0;
  padding: 1rem 1rem 0 0;
}

.archive-meta dt { color: #64748b; }
.archive-meta dd {
  margin: .35rem 0 0;
  font-size: .85rem;
  line-height: 1.5;
}

.login-sheet {
  padding: clamp(2rem, 6vw, 6.5rem);
  background: var(--archive-sheet);
}

.login-sheet__inner {
  width: min(100%, 430px);
  margin: 0 auto;
}

h2 {
  margin: .8rem 0 .5rem;
  font-size: 2.25rem;
  line-height: 1.15;
}

.sheet-intro {
  margin: 0 0 2.5rem;
  color: #64748b;
  line-height: 1.7;
}

.login-form {
  display: grid;
  gap: .7rem;
}

.login-form label {
  margin-top: .65rem;
  font-size: .85rem;
  font-weight: 700;
}

.login-form input {
  width: 100%;
  min-height: 48px;
  box-sizing: border-box;
  padding: .7rem .8rem;
  border: 1px solid var(--archive-rule);
  border-radius: 2px;
  color: var(--archive-ink);
  background: var(--archive-sheet);
  font: inherit;
  transition: border-color 140ms ease, box-shadow 140ms ease;
}

.login-form input:hover { border-color: #94a3b8; }

.login-form input:focus-visible,
.login-form button:focus-visible {
  outline: 3px solid #93c5fd;
  outline-offset: 2px;
}

.form-error {
  margin: .35rem 0 0;
  color: var(--archive-error);
  font-size: .85rem;
  line-height: 1.5;
}

.login-form button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: .55rem;
  min-height: 50px;
  margin-top: 1.15rem;
  border: 1px solid var(--archive-action);
  border-radius: 2px;
  color: #ffffff;
  background: var(--archive-action);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease;
}

.login-form button:hover:not(:disabled) {
  border-color: #1d4ed8;
  background: #1d4ed8;
}

.login-form button:disabled {
  cursor: wait;
  opacity: .72;
}

.security-note {
  margin-top: 2rem;
  padding-top: 1rem;
  border-top: 1px solid var(--archive-rule);
  color: #64748b;
  text-transform: none;
}

.is-spinning { animation: spin 900ms linear infinite; }

@keyframes spin { to { transform: rotate(360deg); } }

@media (max-width: 900px) {
  .archive-gate { grid-template-columns: 1fr; }
  .archive-context {
    padding: 3rem 2.5rem 2.5rem;
    border-right: 0;
    border-bottom: 1px solid var(--archive-rule);
  }
  h1 { font-size: 4rem; }
  .login-sheet { padding: 3.5rem 2.5rem; }
}

@media (max-width: 780px) {
  .archive-context {
    padding: 2.5rem 1.5rem 2rem;
  }
  h1 {
    margin: 1rem 0;
    font-size: 3rem;
    line-height: 1.05;
  }
  .access-link { margin: 1.5rem 0 1.25rem; }
  .archive-meta { grid-template-columns: 1fr; }
  .archive-meta div {
    display: grid;
    grid-template-columns: 7rem 1fr;
    gap: .75rem;
    padding: .7rem 0;
    border-bottom: 1px solid var(--archive-rule);
  }
  .archive-meta dd { margin: 0; }
  .login-sheet { padding: 2.5rem 1.5rem 3rem; }
  .login-sheet__inner { margin: 0; }
}

@media (prefers-reduced-motion: reduce) {
  .login-form input,
  .login-form button { transition: none; }
  .is-spinning { animation: none; }
}
</style>

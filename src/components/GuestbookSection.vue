<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { getMessages, postMessage, type GuestbookMessage } from '../api/client'
import GlassCard from './GlassCard.vue'

const MAX_NAME = 30
const MAX_CONTENT = 500
const MAX_TOTAL = 30
const PAGE_SIZE = 5

const emit = defineEmits<{
  posted: []
}>()

const messages = ref<GuestbookMessage[]>([])
const currentPage = ref(1)
const loading = ref(true)
const loadError = ref('')

const name = ref('')
const content = ref('')
const website = ref('') // 蜜罐字段
const submitting = ref(false)
const submitStatus = ref<{ type: 'success' | 'error'; text: string } | null>(null)

const nameInput = ref<HTMLInputElement | null>(null)
const contentInput = ref<HTMLTextAreaElement | null>(null)

const fieldErrors = reactive({
  name: '',
  content: '',
})

const totalPages = computed(() => Math.max(1, Math.ceil(messages.value.length / PAGE_SIZE)))

const paginatedMessages = computed(() => {
  const start = (currentPage.value - 1) * PAGE_SIZE
  return messages.value.slice(start, start + PAGE_SIZE)
})

const timeFormatter = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

const formatTime = (utcRaw: string) => {
  const iso = utcRaw.includes('T') ? utcRaw : `${utcRaw.replace(' ', 'T')}Z`
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return utcRaw
  return timeFormatter.format(date)
}

const goToPage = (page: number) => {
  if (page < 1 || page > totalPages.value) return
  currentPage.value = page
}

const fetchMessages = async () => {
  loading.value = true
  loadError.value = ''
  try {
    const res = await getMessages()
    messages.value = res.messages.slice(0, MAX_TOTAL)
    if (currentPage.value > totalPages.value) {
      currentPage.value = totalPages.value
    }
  } catch (err) {
    loadError.value = err instanceof Error ? err.message : '留言加载失败，请稍后重试'
  } finally {
    loading.value = false
  }
}

const validateName = () => {
  const trimmed = name.value.trim()
  if (!trimmed) {
    fieldErrors.name = `请输入昵称（1–${MAX_NAME} 字）`
    nameInput.value?.setCustomValidity(fieldErrors.name)
    return false
  }
  if (trimmed.length > MAX_NAME) {
    fieldErrors.name = `昵称最多 ${MAX_NAME} 个字符`
    nameInput.value?.setCustomValidity(fieldErrors.name)
    return false
  }
  fieldErrors.name = ''
  nameInput.value?.setCustomValidity('')
  return true
}

const validateContent = () => {
  const trimmed = content.value.trim()
  if (!trimmed) {
    fieldErrors.content = `请输入留言内容（1–${MAX_CONTENT} 字）`
    contentInput.value?.setCustomValidity(fieldErrors.content)
    return false
  }
  if (trimmed.length > MAX_CONTENT) {
    fieldErrors.content = `留言最多 ${MAX_CONTENT} 个字符`
    contentInput.value?.setCustomValidity(fieldErrors.content)
    return false
  }
  fieldErrors.content = ''
  contentInput.value?.setCustomValidity('')
  return true
}

const onNameInput = () => {
  if (fieldErrors.name) validateName()
  else nameInput.value?.setCustomValidity('')
  if (submitStatus.value?.type === 'error') submitStatus.value = null
}

const onContentInput = () => {
  if (fieldErrors.content) validateContent()
  else contentInput.value?.setCustomValidity('')
  if (submitStatus.value?.type === 'error') submitStatus.value = null
}

const onSubmit = async () => {
  if (submitting.value) return
  submitStatus.value = null

  const nameOk = validateName()
  const contentOk = validateContent()
  if (!nameOk) {
    nameInput.value?.focus()
    return
  }
  if (!contentOk) {
    contentInput.value?.focus()
    return
  }

  submitting.value = true
  try {
    const res = await postMessage({
      name: name.value.trim(),
      content: content.value.trim(),
      website: website.value,
    })
    if (res.message) {
      messages.value = [res.message, ...messages.value].slice(0, MAX_TOTAL)
      currentPage.value = 1
      emit('posted')
    }
    content.value = ''
    fieldErrors.name = ''
    fieldErrors.content = ''
    nameInput.value?.setCustomValidity('')
    contentInput.value?.setCustomValidity('')
    submitStatus.value = { type: 'success', text: '留言已发送，感谢来访！' }
  } catch (err) {
    submitStatus.value = {
      type: 'error',
      text: err instanceof Error ? err.message : '发送失败，请稍后再试',
    }
  } finally {
    submitting.value = false
  }
}

onMounted(() => {
  void fetchMessages()
})
</script>

<template>
  <div class="guestbook-stack">
    <GlassCard>
      <form class="gb-form" novalidate aria-labelledby="gb-form-title" @submit.prevent="onSubmit">
        <div class="gb-head">
          <h3 id="gb-form-title">写一条留言</h3>
        </div>

        <div class="field">
          <label for="gb-name">昵称 <span class="req" aria-hidden="true">*</span></label>
          <input
            id="gb-name"
            ref="nameInput"
            v-model="name"
            name="name"
            type="text"
            required
            :maxlength="MAX_NAME"
            autocomplete="nickname"
            enterkeyhint="next"
            placeholder="你的称呼（1–30 字）"
            :aria-invalid="fieldErrors.name ? 'true' : 'false'"
            :aria-describedby="fieldErrors.name ? 'gb-name-error' : undefined"
            @blur="validateName"
            @input="onNameInput"
          />
          <p v-if="fieldErrors.name" id="gb-name-error" class="field-error">
            {{ fieldErrors.name }}
          </p>
        </div>

        <div class="field">
          <div class="label-row">
            <label for="gb-content">留言内容 <span class="req" aria-hidden="true">*</span></label>
            <span class="counter" :class="{ limit: content.length >= MAX_CONTENT }">
              {{ content.length }} / {{ MAX_CONTENT }}
            </span>
          </div>
          <textarea
            id="gb-content"
            ref="contentInput"
            v-model="content"
            name="content"
            rows="3"
            required
            :maxlength="MAX_CONTENT"
            placeholder="打个招呼、提个建议，或者聊聊正在折腾的项目…"
            :aria-invalid="fieldErrors.content ? 'true' : 'false'"
            :aria-describedby="fieldErrors.content ? 'gb-content-error' : undefined"
            @blur="validateContent"
            @input="onContentInput"
          />
          <p v-if="fieldErrors.content" id="gb-content-error" class="field-error">
            {{ fieldErrors.content }}
          </p>
        </div>

        <!-- 蜜罐字段：对视觉与读屏器均隐藏，防机器人自动填充 -->
        <div class="visually-hidden" aria-hidden="true">
          <label for="gb-website">Website</label>
          <input
            id="gb-website"
            v-model="website"
            type="text"
            name="website"
            tabindex="-1"
            autocomplete="off"
          />
        </div>

        <div class="actions">
          <button class="btn primary" type="submit" :disabled="submitting">
            {{ submitting ? '发送中…' : '发布留言' }}
          </button>
          <p
            v-if="submitStatus"
            role="status"
            aria-live="polite"
            class="status-msg"
            :class="submitStatus.type"
          >
            {{ submitStatus.text }}
          </p>
        </div>
      </form>
    </GlassCard>

    <GlassCard class="list-card">
      <div class="gb-head">
        <div class="gb-title-group">
          <h3>最新留言</h3>
          <span v-if="messages.length" class="gb-count">近期 {{ messages.length }} 条</span>
        </div>
        <button class="refresh-btn" type="button" :disabled="loading" @click="fetchMessages">
          {{ loading ? '加载中…' : '刷新' }}
        </button>
      </div>

      <div v-if="loading && !messages.length" class="empty">正在读取留言…</div>
      <div v-else-if="loadError" class="empty error-box">
        <p>{{ loadError }}</p>
        <button class="refresh-btn" type="button" @click="fetchMessages">重试</button>
      </div>
      <div v-else-if="!messages.length" class="empty">还没有留言，来抢个沙发吧 ✨</div>
      <template v-else>
        <ul class="msg-list">
          <li v-for="m in paginatedMessages" :key="m.id" class="msg-item">
            <div class="msg-meta">
              <strong class="msg-author">{{ m.name }}</strong>
              <time class="msg-time" :datetime="m.created_at">{{ formatTime(m.created_at) }}</time>
            </div>
            <p class="msg-body">{{ m.content }}</p>
          </li>
        </ul>

        <nav v-if="totalPages > 1" class="pagination" aria-label="留言分页">
          <button
            class="page-btn"
            type="button"
            :disabled="currentPage <= 1"
            @click="goToPage(currentPage - 1)"
          >
            上一页
          </button>
          <div class="page-numbers">
            <button
              v-for="page in totalPages"
              :key="page"
              class="page-btn num"
              :class="{ active: page === currentPage }"
              type="button"
              :aria-current="page === currentPage ? 'page' : undefined"
              @click="goToPage(page)"
            >
              {{ page }}
            </button>
          </div>
          <button
            class="page-btn"
            type="button"
            :disabled="currentPage >= totalPages"
            @click="goToPage(currentPage + 1)"
          >
            下一页
          </button>
        </nav>
      </template>
    </GlassCard>
  </div>
</template>

<style scoped>
.guestbook-stack {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.gb-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-bottom: 18px;
}

.gb-title-group {
  display: flex;
  align-items: baseline;
  gap: 10px;
}

.gb-head h3 {
  font-size: 18px;
  margin: 0;
}

.gb-count {
  font-family: var(--mono);
  font-size: 12px;
  color: var(--muted);
}

.gb-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.label-row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px;
}

label {
  font-size: 14px;
  color: var(--text);
  font-weight: 500;
}

.req {
  color: var(--b);
}

.counter {
  font-family: var(--mono);
  font-size: 12px;
  color: var(--muted);
}

.counter.limit {
  color: var(--d);
}

input[type='text'],
textarea {
  width: 100%;
  font: inherit;
  font-size: max(1rem, 1em);
  color: var(--text);
  background: rgba(5, 6, 13, 0.55);
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 11px 14px;
  min-height: 48px;
  transition: border-color 0.25s, box-shadow 0.25s;
}

textarea {
  resize: vertical;
  min-height: 96px;
  line-height: 1.6;
}

input[type='text']::placeholder,
textarea::placeholder {
  color: rgba(139, 144, 173, 0.65);
}

input[type='text']:focus-visible,
textarea:focus-visible {
  outline: none;
  border-color: var(--b);
  box-shadow: 0 0 0 3px rgba(34, 211, 238, 0.16);
}

input[type='text']:user-invalid,
textarea:user-invalid,
input[type='text'][aria-invalid='true'],
textarea[aria-invalid='true'] {
  border-color: var(--d);
}

.field-error {
  font-size: 13px;
  color: var(--d);
}

.actions {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
}

.actions .btn:disabled {
  opacity: 0.65;
  cursor: not-allowed;
  transform: none;
}

.status-msg {
  font-size: 13.5px;
}

.status-msg.success {
  color: var(--c);
}

.status-msg.error {
  color: var(--d);
}

.refresh-btn {
  font: 500 12.5px var(--mono);
  color: var(--muted);
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid var(--line);
  border-radius: 999px;
  padding: 4px 12px;
  cursor: pointer;
  transition: color 0.2s, border-color 0.2s;
}

.refresh-btn:hover:not(:disabled) {
  color: var(--text);
  border-color: rgba(255, 255, 255, 0.25);
}

.refresh-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.msg-list {
  list-style: none;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.msg-item {
  padding: 14px 16px;
  border-radius: 14px;
  border: 1px solid var(--line);
  background: rgba(255, 255, 255, 0.025);
}

.msg-meta {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 10px;
  margin-bottom: 6px;
}

.msg-author {
  font-size: 14.5px;
  color: var(--text);
  font-weight: 600;
}

.msg-time {
  font-family: var(--mono);
  font-size: 12px;
  color: var(--muted);
  white-space: nowrap;
}

.msg-body {
  font-size: 14.5px;
  color: var(--muted);
  white-space: pre-wrap;
  word-break: break-word;
}

.pagination {
  margin-top: 18px;
  padding-top: 16px;
  border-top: 1px solid var(--line);
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.page-numbers {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.page-btn {
  font: 500 13px var(--mono);
  color: var(--muted);
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 6px 12px;
  min-height: 34px;
  cursor: pointer;
  transition: color 0.2s, border-color 0.2s, background-color 0.2s;
}

.page-btn.num {
  min-width: 34px;
  padding: 6px 8px;
}

.page-btn:hover:not(:disabled) {
  color: var(--text);
  border-color: rgba(255, 255, 255, 0.25);
}

.page-btn.active {
  color: var(--text);
  border-color: rgba(34, 211, 238, 0.5);
  background: rgba(34, 211, 238, 0.14);
}

.page-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.empty {
  padding: 36px 16px;
  text-align: center;
  color: var(--muted);
  font-size: 14px;
  border: 1px dashed var(--line);
  border-radius: 14px;
}

.error-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  color: var(--d);
}

.visually-hidden {
  position: absolute;
  clip-path: inset(50%);
  overflow: hidden;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  border: 0;
  white-space: nowrap;
}
</style>

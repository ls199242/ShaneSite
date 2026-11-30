import { onBeforeUnmount, onMounted, ref } from 'vue'

export function useTypewriter(words: string[], typeMs = 70, deleteMs = 30, holdMs = 1400) {
  const text = ref('')
  let wi = 0
  let ci = 0
  let deleting = false
  let timer = 0

  const tick = () => {
    const word = words[wi]
    ci += deleting ? -1 : 1
    text.value = word.slice(0, ci)
    let delay = deleting ? deleteMs : typeMs
    if (!deleting && ci === word.length) {
      deleting = true
      delay = holdMs
    } else if (deleting && ci === 0) {
      deleting = false
      wi = (wi + 1) % words.length
      delay = 400
    }
    timer = window.setTimeout(tick, delay)
  }

  onMounted(tick)
  onBeforeUnmount(() => clearTimeout(timer))
  return text
}

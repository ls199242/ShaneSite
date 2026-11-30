import { ref } from 'vue'
import { getStats, recordVisit, type SiteStats } from '../api/client'

const VISIT_FLAG = 'hiback:visited'

export function useSiteStats() {
  const stats = ref<SiteStats | null>(null)
  const statsLoading = ref(true)

  const loadStats = async () => {
    statsLoading.value = true
    try {
      let visited = false
      try {
        visited = sessionStorage.getItem(VISIT_FLAG) === '1'
      } catch {
        // Ignore storage errors in restricted contexts
      }

      const data = visited ? await getStats() : await recordVisit()
      stats.value = data

      if (!visited) {
        try {
          sessionStorage.setItem(VISIT_FLAG, '1')
        } catch {
          // Ignore storage errors
        }
      }
    } catch {
      // Gracefully keep null so UI degrades to '--'
    } finally {
      statsLoading.value = false
    }
  }

  const incrementMessages = () => {
    if (stats.value) {
      stats.value = { ...stats.value, messages: stats.value.messages + 1 }
    } else {
      void getStats()
        .then((data) => {
          stats.value = data
        })
        .catch(() => {})
    }
  }

  return {
    stats,
    statsLoading,
    loadStats,
    incrementMessages,
  }
}

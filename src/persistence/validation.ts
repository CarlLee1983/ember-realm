import { z } from 'zod'

// 在載入存檔結構前關閉動態編譯，避免瀏覽器的內容安全政策阻擋 Zod 的能力探測。
z.config({ jitless: true })

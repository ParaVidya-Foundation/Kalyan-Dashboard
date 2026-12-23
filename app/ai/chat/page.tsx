import ChartAssistant from "@/components/Chatbot/ChartAssistant"

export default function AIChatPage() {
  return (
    <div className="h-[calc(100dvh-var(--header-h,64px)-2.5rem)] min-h-[420px]">
      <ChartAssistant page />
    </div>
  )
}

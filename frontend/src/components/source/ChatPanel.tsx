'use client'

import { useState, useRef, useEffect, useId, useMemo, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { Bot, User, Send, Loader2, FileText, Lightbulb, StickyNote, Clock, Sparkles, ArrowUp, AlertCircle } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import { format, isToday } from 'date-fns'
import {
  SourceChatMessage,
  SourceChatContextIndicator,
  BaseChatSession
} from '@/lib/types/api'
import { ModelSelector } from './ModelSelector'
import { SessionManager } from '@/components/source/SessionManager'
import { MessageActions } from '@/components/source/MessageActions'
import {
  convertReferencesToCompactMarkdown,
  createCompactReferenceLinkComponent,
  convertReferencesToCitations,
  createCitationLinkComponent,
  ReferenceType
} from '@/lib/utils/source-references'
import { CitationChip } from '@/components/chat/Citation'
import { FollowupChips } from '@/components/chat/FollowupChips'
import { useModalManager } from '@/lib/hooks/use-modal-manager'
import { toast } from 'sonner'
import { useTranslation } from '@/lib/hooks/use-translation'

interface NotebookContextPill {
  /** Number of sources currently enabled (insights or full) for the chat context. */
  sourcesEnabled: number
  /** Estimated token count of the current context. */
  tokenCount: number
  /** Expand the (possibly collapsed) sources column. */
  onExpandSources?: () => void
}

interface ChatPanelProps {
  messages: SourceChatMessage[]
  isStreaming: boolean
  contextIndicators: SourceChatContextIndicator | null
  onSendMessage: (message: string, modelOverride?: string) => void
  modelOverride?: string
  onModelChange?: (model?: string) => void
  // Session management props
  sessions?: BaseChatSession[]
  currentSessionId?: string | null
  onCreateSession?: (title: string) => void
  onSelectSession?: (sessionId: string) => void
  onDeleteSession?: (sessionId: string) => void
  onUpdateSession?: (sessionId: string, title: string) => void
  loadingSessions?: boolean
  // Generic props for reusability
  title?: string
  contextType?: 'source' | 'notebook'
  // Notebook ID for saving notes
  notebookId?: string
  // --- Notebook-only props (ignored when contextType === 'source') ---
  /** Header context pill data; also drives the "no enabled sources" warning. */
  notebookContextPill?: NotebookContextPill
  /** `${type}:${id}` → display title, used by citation tooltips and source chips. */
  referenceTitles?: Record<string, string>
  /** Optional node rendered at the top of the message flow (e.g. podcast progress). */
  messageFlowHeader?: React.ReactNode
  /** Titles feeding the follow-up suggestion chips heuristics. */
  followupSourceTitles?: string[]
}

/** HH:mm for same-day messages, MM-dd HH:mm across days. */
function formatMessageTime(timestamp?: string): string {
  if (!timestamp) return ''
  const date = new Date(timestamp)
  if (Number.isNaN(date.getTime())) return ''
  return isToday(date) ? format(date, 'HH:mm') : format(date, 'MM-dd HH:mm')
}

/** Thousands separator; abbreviate at 100K+ (e.g. 128K). */
function formatTokenCount(count: number): string {
  if (count >= 100_000) return `${Math.round(count / 1000)}K`
  return count.toLocaleString()
}

export function ChatPanel({
  messages,
  isStreaming,
  contextIndicators,
  onSendMessage,
  modelOverride,
  onModelChange,
  sessions = [],
  currentSessionId,
  onCreateSession,
  onSelectSession,
  onDeleteSession,
  onUpdateSession,
  loadingSessions = false,
  title,
  contextType = 'source',
  notebookId,
  notebookContextPill,
  referenceTitles,
  messageFlowHeader,
  followupSourceTitles
}: ChatPanelProps) {
  const { t } = useTranslation()
  const chatInputId = useId()
  const [input, setInput] = useState('')
  const [sessionManagerOpen, setSessionManagerOpen] = useState(false)
  const scrollAreaRef = useRef<HTMLDivElement>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const { openModal } = useModalManager()

  const handleReferenceClick = useCallback((type: string, id: string) => {
    const modalType = type === 'source_insight' ? 'insight' : type as 'source' | 'note' | 'insight'

    try {
      openModal(modalType, id)
      // Note: The modal system uses URL parameters and doesn't throw errors for missing items.
      // The modal component itself will handle displaying "not found" states.
      // This try-catch is here for future enhancements or unexpected errors.
    } catch {
      toast.error(t('common.noResults'))
    }
  }, [openModal, t])

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const handleSend = () => {
    if (input.trim() && !isStreaming) {
      onSendMessage(input.trim(), modelOverride)
      setInput('')
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    // Detect platform for correct modifier key
    const isMac = typeof navigator !== 'undefined' && navigator.userAgent.toUpperCase().indexOf('MAC') >= 0
    const isModifierPressed = isMac ? e.metaKey : e.ctrlKey

    if (e.key === 'Enter' && isModifierPressed) {
      e.preventDefault()
      handleSend()
    }
  }

  // Detect platform for placeholder text
  const isMac = typeof navigator !== 'undefined' && navigator.userAgent.toUpperCase().indexOf('MAC') >= 0
  const keyHint = isMac ? '⌘+Enter' : 'Ctrl+Enter'

  // ==========================================================================
  // Notebook layout (workbench middle column)
  // ==========================================================================
  if (contextType === 'notebook') {
    const lastMessage = messages[messages.length - 1]
    const showFollowups = !isStreaming && lastMessage?.type === 'ai'

    return (
      <>
      <Card className="flex flex-col h-full flex-1 overflow-hidden">
        {/* Column header: title + subtitle + context pill + sessions entry */}
        <div className="flex flex-shrink-0 items-center gap-2 px-4 pb-2 pt-3">
          <CardTitle className="flex-shrink-0 whitespace-nowrap text-[15px] font-semibold leading-tight">
            {t('chatColumn.title', '笔记对话')}
          </CardTitle>
          {notebookContextPill?.sourcesEnabled === 0 ? (
            <span className="hidden min-w-0 items-center gap-1 text-[11.5px] text-destructive sm:flex">
              <AlertCircle className="h-3 w-3 flex-shrink-0" />
              <span className="truncate">{t('chatColumn.subtitleEmpty', '未开启任何来源，AI 将无法基于资料回答')}</span>
            </span>
          ) : (
            <span className="hidden min-w-0 truncate text-[11.5px] text-muted-foreground sm:block">
              {t('chatColumn.subtitle', '回答均可溯源至已开启来源')}
            </span>
          )}
          <span className="flex-1" />
          {notebookContextPill && (
            <TooltipProvider delayDuration={200}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={notebookContextPill.onExpandSources}
                    className="flex min-w-0 max-w-[60vw] items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary transition-colors hover:bg-primary/20"
                  >
                    <span className="h-1.5 w-1.5 flex-shrink-0 rounded-full bg-primary" />
                    <span className="min-w-0 truncate">
                      {t('chatColumn.contextPill', '上下文：{{sources}} 个来源 · 约 {{tokens}} tokens', {
                        sources: notebookContextPill.sourcesEnabled,
                        tokens: formatTokenCount(notebookContextPill.tokenCount)
                      })}
                    </span>
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom">
                  <p>{t('chatColumn.contextPillTooltip', '当前对话将携带的上下文规模，由左栏开关决定')}</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
          {onSelectSession && onCreateSession && onDeleteSession && (
            <Dialog open={sessionManagerOpen} onOpenChange={setSessionManagerOpen}>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 flex-shrink-0"
                title={t('chat.sessions')}
                onClick={() => setSessionManagerOpen(true)}
                disabled={loadingSessions}
              >
                <Clock className="h-4 w-4" />
              </Button>
              <DialogContent className="sm:max-w-[420px] p-0 overflow-hidden">
                <DialogTitle className="sr-only">{t('chat.sessionsTitle')}</DialogTitle>
                <SessionManager
                  sessions={sessions}
                  currentSessionId={currentSessionId ?? null}
                  onCreateSession={(title) => onCreateSession?.(title)}
                  onSelectSession={(sessionId) => {
                    onSelectSession(sessionId)
                    setSessionManagerOpen(false)
                  }}
                  onUpdateSession={(sessionId, title) => onUpdateSession?.(sessionId, title)}
                  onDeleteSession={(sessionId) => onDeleteSession?.(sessionId)}
                  loadingSessions={loadingSessions}
                />
              </DialogContent>
            </Dialog>
          )}
        </div>

        <CardContent className="flex-1 flex flex-col min-h-0 p-0">
          <ScrollArea className="flex-1 min-h-0 px-4" ref={scrollAreaRef}>
            <div className="space-y-4 py-4">
              {/* Inline slot at the top of the flow (e.g. active podcast progress) */}
              {messageFlowHeader}
              {messages.length === 0 ? (
                <div className="text-center text-muted-foreground py-8">
                  <Sparkles className="h-10 w-10 mx-auto mb-4 text-primary/40" />
                  <p className="text-sm">{t('chat.startConversation').replace('{type}', t('common.notebook'))}</p>
                  <p className="text-xs mt-2">{t('chat.askQuestions')}</p>
                </div>
              ) : (
                messages.map((message) => (
                  message.type === 'human' ? (
                    // User message: right-aligned light-gray bubble + timestamp
                    <div key={message.id} className="flex flex-col items-end">
                      <div className="max-w-[75%] rounded-2xl bg-muted px-3.5 py-2.5">
                        <p className="text-sm leading-relaxed break-words whitespace-pre-wrap">{message.content}</p>
                      </div>
                      {message.timestamp && (
                        <span className="mt-1 text-[11px] text-muted-foreground">
                          {formatMessageTime(message.timestamp)}
                        </span>
                      )}
                    </div>
                  ) : (
                    // AI message: sparkle marker + markdown body + citation chips + actions
                    <div key={message.id} className="flex gap-2.5">
                      <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-primary/10">
                        <Sparkles className="h-3.5 w-3.5 text-primary" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <NotebookAIMessageContent
                          content={message.content}
                          onReferenceClick={handleReferenceClick}
                          referenceTitles={referenceTitles}
                        />
                        <MessageActions
                          content={message.content}
                          notebookId={notebookId}
                        />
                      </div>
                    </div>
                  )
                ))
              )}
              {isStreaming && (
                <div className="flex gap-2.5">
                  <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-primary/10">
                    <Sparkles className="h-3.5 w-3.5 text-primary" />
                  </div>
                  <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    {t('chatColumn.thinking', '正在思考…')}
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          </ScrollArea>

          {/* Input area */}
          <div className="flex-shrink-0 space-y-2 border-t px-4 pb-4 pt-2">
            {showFollowups && (
              <FollowupChips
                sourceTitles={followupSourceTitles ?? []}
                lastAiMessage={lastMessage?.content}
                onSelect={(question) => setInput(question)}
              />
            )}
            <div className="rounded-2xl border bg-card px-3 py-2 shadow-sm focus-within:ring-2 focus-within:ring-ring/40">
              <Textarea
                id={chatInputId}
                name="chat-message"
                autoComplete="off"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={`${t('chatColumn.inputPlaceholder', '基于本笔记本内容提问…')} (${t('chat.pressToSend').replace('{key}', keyHint)})`}
                disabled={isStreaming}
                className="min-h-[28px] max-h-[144px] resize-none border-0 bg-transparent px-1 py-1 text-sm shadow-none focus-visible:ring-0"
                rows={1}
              />
              <div className="mt-1 flex items-center justify-between gap-2">
                {onModelChange ? (
                  <div className="min-w-0 [&_button]:h-7 [&_button]:gap-1.5 [&_button]:text-xs">
                    <ModelSelector
                      currentModel={modelOverride}
                      onModelChange={onModelChange}
                      disabled={isStreaming}
                    />
                  </div>
                ) : (
                  <span />
                )}
                <Button
                  onClick={handleSend}
                  disabled={!input.trim() || isStreaming}
                  size="icon"
                  title={t('chatColumn.send', '发送')}
                  className="h-9 w-9 flex-shrink-0 rounded-full bg-primary text-primary-foreground hover:bg-primary/90"
                >
                  {isStreaming ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ArrowUp className="h-4 w-4" />
                  )}
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      </>
    )
  }

  // ==========================================================================
  // Source layout (source detail page) — unchanged legacy behavior
  // ==========================================================================
  return (
    <>
    <Card className="flex flex-col h-full flex-1 overflow-hidden">
      <CardHeader className="pb-3 flex-shrink-0">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Bot className="h-5 w-5" />
            {title || t('chat.chatWith').replace('{name}', t('navigation.sources'))}
          </CardTitle>
          {onSelectSession && onCreateSession && onDeleteSession && (
            <Dialog open={sessionManagerOpen} onOpenChange={setSessionManagerOpen}>
              <Button
                variant="ghost"
                size="sm"
                className="gap-2"
                onClick={() => setSessionManagerOpen(true)}
                disabled={loadingSessions}
              >
                <Clock className="h-4 w-4" />
                <span className="text-xs">{t('chat.sessions')}</span>
              </Button>
              <DialogContent className="sm:max-w-[420px] p-0 overflow-hidden">
                <DialogTitle className="sr-only">{t('chat.sessionsTitle')}</DialogTitle>
                <SessionManager
                  sessions={sessions}
                  currentSessionId={currentSessionId ?? null}
                  onCreateSession={(title) => onCreateSession?.(title)}
                  onSelectSession={(sessionId) => {
                    onSelectSession(sessionId)
                    setSessionManagerOpen(false)
                  }}
                  onUpdateSession={(sessionId, title) => onUpdateSession?.(sessionId, title)}
                  onDeleteSession={(sessionId) => onDeleteSession?.(sessionId)}
                  loadingSessions={loadingSessions}
                />
              </DialogContent>
            </Dialog>
          )}
        </div>
      </CardHeader>
      <CardContent className="flex-1 flex flex-col min-h-0 p-0">
        <ScrollArea className="flex-1 min-h-0 px-4" ref={scrollAreaRef}>
          <div className="space-y-4 py-4">
            {messages.length === 0 ? (
              <div className="text-center text-muted-foreground py-8">
                <Bot className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p className="text-sm">
                  {t('chat.startConversation').replace('{type}', t('navigation.sources'))}
                </p>
                <p className="text-xs mt-2">{t('chat.askQuestions')}</p>
              </div>
            ) : (
              messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex gap-3 ${
                    message.type === 'human' ? 'justify-end' : 'justify-start'
                  }`}
                >
                  {message.type === 'ai' && (
                    <div className="flex-shrink-0">
                      <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                        <Bot className="h-4 w-4" />
                      </div>
                    </div>
                  )}
                  <div className="flex flex-col gap-2 max-w-[80%]">
                    <div
                      className={`rounded-lg px-4 py-2 ${
                        message.type === 'human'
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-muted'
                      }`}
                    >
                      {message.type === 'ai' ? (
                        <AIMessageContent
                          content={message.content}
                          onReferenceClick={handleReferenceClick}
                        />
                      ) : (
                        <p className="text-sm break-all">{message.content}</p>
                      )}
                    </div>
                    {message.type === 'ai' && (
                      <MessageActions
                        content={message.content}
                        notebookId={notebookId}
                      />
                    )}
                  </div>
                  {message.type === 'human' && (
                    <div className="flex-shrink-0">
                      <div className="h-8 w-8 rounded-full bg-primary flex items-center justify-center">
                        <User className="h-4 w-4 text-primary-foreground" />
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
            {isStreaming && (
              <div className="flex gap-3 justify-start">
                <div className="flex-shrink-0">
                  <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                    <Bot className="h-4 w-4" />
                  </div>
                </div>
                <div className="rounded-lg px-4 py-2 bg-muted">
                  <Loader2 className="h-4 w-4 animate-spin" />
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        </ScrollArea>

        {/* Context Indicators */}
        {contextIndicators && (
          <div className="border-t px-4 py-2">
            <div className="flex flex-wrap gap-2 text-xs">
              {contextIndicators.sources?.length > 0 && (
                <Badge variant="outline" className="gap-1">
                  <FileText className="h-3 w-3" />
                  {contextIndicators.sources.length} {t('navigation.sources')}
                </Badge>
              )}
              {contextIndicators.insights?.length > 0 && (
                <Badge variant="outline" className="gap-1">
                  <Lightbulb className="h-3 w-3" />
                  {contextIndicators.insights.length} {contextIndicators.insights.length === 1 ? t('common.insight') : t('common.insights')}
                </Badge>
              )}
              {contextIndicators.notes?.length > 0 && (
                <Badge variant="outline" className="gap-1">
                  <StickyNote className="h-3 w-3" />
                  {contextIndicators.notes.length} {contextIndicators.notes.length === 1 ? t('common.note') : t('common.notes')}
                </Badge>
              )}
            </div>
          </div>
        )}

        {/* Input Area */}
        <div className="flex-shrink-0 p-4 space-y-3 border-t">
          {/* Model selector */}
          {onModelChange && (
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">{t('chat.model')}</span>
              <ModelSelector
                currentModel={modelOverride}
                onModelChange={onModelChange}
                disabled={isStreaming}
              />
            </div>
          )}

          <div className="flex gap-2 items-end min-w-0">
            <Textarea
              id={chatInputId}
              name="chat-message"
              autoComplete="off"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={`${t('chat.sendPlaceholder')} (${t('chat.pressToSend').replace('{key}', keyHint)})`}
              disabled={isStreaming}
              className="flex-1 min-h-[40px] max-h-[100px] resize-none py-2 px-3 min-w-0"
              rows={1}
            />
            <Button
              onClick={handleSend}
              disabled={!input.trim() || isStreaming}
              size="icon"
              className="h-[40px] w-[40px] flex-shrink-0"
            >
              {isStreaming ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>

    </>
  )
}

// Helper component to render AI messages with clickable references (source chat)
function AIMessageContent({
  content,
  onReferenceClick
}: {
  content: string
  onReferenceClick: (type: string, id: string) => void
}) {
  const { t } = useTranslation()
  // Convert references to compact markdown with numbered citations
  const markdownWithCompactRefs = convertReferencesToCompactMarkdown(content, t('common.references'))

  // Create custom link component for compact references
  const LinkComponent = createCompactReferenceLinkComponent(onReferenceClick)

  return (
    <div className="prose prose-sm prose-neutral dark:prose-invert max-w-none break-words prose-headings:font-semibold prose-a:text-primary prose-a:break-all prose-code:bg-muted prose-code:px-1 prose-code:py-0.5 prose-code:rounded prose-p:mb-4 prose-p:leading-7 prose-li:mb-2">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          a: LinkComponent,
          p: ({ children }) => <p className="mb-4">{children}</p>,
          h1: ({ children }) => <h1 className="mb-4 mt-6">{children}</h1>,
          h2: ({ children }) => <h2 className="mb-3 mt-5">{children}</h2>,
          h3: ({ children }) => <h3 className="mb-3 mt-4">{children}</h3>,
          h4: ({ children }) => <h4 className="mb-2 mt-4">{children}</h4>,
          h5: ({ children }) => <h5 className="mb-2 mt-3">{children}</h5>,
          h6: ({ children }) => <h6 className="mb-2 mt-3">{children}</h6>,
          li: ({ children }) => <li className="mb-1">{children}</li>,
          ul: ({ children }) => <ul className="mb-4 space-y-1">{children}</ul>,
          ol: ({ children }) => <ol className="mb-4 space-y-1">{children}</ol>,
          table: ({ children }) => (
            <div className="my-4 overflow-x-auto">
              <table className="min-w-full border-collapse border border-border">{children}</table>
            </div>
          ),
          thead: ({ children }) => <thead className="bg-muted">{children}</thead>,
          tbody: ({ children }) => <tbody>{children}</tbody>,
          tr: ({ children }) => <tr className="border-b border-border">{children}</tr>,
          th: ({ children }) => <th className="border border-border px-3 py-2 text-left font-semibold">{children}</th>,
          td: ({ children }) => <td className="border border-border px-3 py-2">{children}</td>,
        }}
      >
        {markdownWithCompactRefs}
      </ReactMarkdown>
    </div>
  )
}

// AI message renderer for the notebook workbench: numbered citation badges
// inline + aggregated source chips row below the body.
function NotebookAIMessageContent({
  content,
  onReferenceClick,
  referenceTitles
}: {
  content: string
  onReferenceClick: (type: string, id: string) => void
  referenceTitles?: Record<string, string>
}) {
  const { markdown, references } = useMemo(() => convertReferencesToCitations(content), [content])

  const resolveTitle = useCallback(
    (type: ReferenceType, id: string) => referenceTitles?.[`${type}:${id}`],
    [referenceTitles]
  )

  const LinkComponent = useMemo(
    () => createCitationLinkComponent({ onReferenceClick, resolveTitle }),
    [onReferenceClick, resolveTitle]
  )

  return (
    <div>
      <div className="prose prose-sm prose-neutral dark:prose-invert max-w-none break-words prose-headings:font-semibold prose-a:text-primary prose-a:break-all prose-code:bg-muted prose-code:px-1 prose-code:py-0.5 prose-code:rounded prose-p:mb-3 prose-p:leading-7 prose-li:mb-2">
        <ReactMarkdown
          remarkPlugins={[remarkGfm, remarkMath]}
          rehypePlugins={[rehypeKatex]}
          components={{
            a: LinkComponent,
            p: ({ children }) => <p className="mb-3 last:mb-0">{children}</p>,
            h1: ({ children }) => <h1 className="mb-4 mt-6">{children}</h1>,
            h2: ({ children }) => <h2 className="mb-3 mt-5">{children}</h2>,
            h3: ({ children }) => <h3 className="mb-3 mt-4">{children}</h3>,
            h4: ({ children }) => <h4 className="mb-2 mt-4">{children}</h4>,
            h5: ({ children }) => <h5 className="mb-2 mt-3">{children}</h5>,
            h6: ({ children }) => <h6 className="mb-2 mt-3">{children}</h6>,
            li: ({ children }) => <li className="mb-1">{children}</li>,
            ul: ({ children }) => <ul className="mb-4 space-y-1">{children}</ul>,
            ol: ({ children }) => <ol className="mb-4 space-y-1">{children}</ol>,
            // Table as a white card: horizontal dividers only, first column
            // acts as an indigo row label.
            table: ({ children }) => (
              <div className="my-3 overflow-x-auto rounded-xl border bg-card">
                <table className="min-w-full border-collapse text-[13px]">{children}</table>
              </div>
            ),
            thead: ({ children }) => <thead className="bg-muted/50">{children}</thead>,
            tbody: ({ children }) => <tbody className="divide-y divide-border">{children}</tbody>,
            tr: ({ children }) => <tr>{children}</tr>,
            th: ({ children }) => <th className="px-3 py-2 text-left font-medium text-muted-foreground">{children}</th>,
            td: ({ children }) => <td className="px-3 py-2 align-top first:whitespace-nowrap first:font-medium first:text-primary">{children}</td>,
          }}
        >
          {markdown}
        </ReactMarkdown>
      </div>
      {references.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {references.map((reference) => (
            <CitationChip
              key={`${reference.type}:${reference.id}`}
              number={reference.number}
              type={reference.type}
              id={reference.id}
              title={referenceTitles?.[`${reference.type}:${reference.id}`]}
              onClick={onReferenceClick}
            />
          ))}
        </div>
      )}
    </div>
  )
}

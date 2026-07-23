'use client'

import { AppShell } from '@/components/layout/AppShell'
import { RebuildEmbeddings } from './components/RebuildEmbeddings'
import { SystemInfo } from './components/SystemInfo'
import { useTranslation } from '@/lib/hooks/use-translation'

export default function AdvancedPage() {
  const { t } = useTranslation()
  return (
    <AppShell>
      <div className="flex-1 overflow-y-auto">
        <div className="p-6">
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl font-semibold">{t('advanced.title')}</h1>
              <p className="text-muted-foreground mt-1">
                {t('advanced.desc')}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <SystemInfo />
              <RebuildEmbeddings />
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  )
}

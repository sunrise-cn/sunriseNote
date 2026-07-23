'use client'

import { AppShell } from '@/components/layout/AppShell'
import { SettingsForm } from './components/SettingsForm'
import { useSettings } from '@/lib/hooks/use-settings'
import { Button } from '@/components/ui/button'
import { RefreshCw } from 'lucide-react'
import { useTranslation } from '@/lib/hooks/use-translation'

export default function SettingsPage() {
  const { t } = useTranslation()
  const { refetch } = useSettings()

  return (
    <AppShell>
      <div className="flex-1 overflow-y-auto">
        <div className="p-6">
          <div>
            <div className="flex items-center gap-4 mb-1">
              <h1 className="text-2xl font-semibold">{t('navigation.settings')}</h1>
              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => refetch()} aria-label={t('common.refresh')}>
                <RefreshCw className="h-4 w-4" />
              </Button>
            </div>
            <p className="text-muted-foreground mb-6">{t('settings.pageDesc', '管理应用偏好与默认行为')}</p>

            <SettingsForm />
          </div>
        </div>
      </div>
    </AppShell>
  )
}

<template>
  <el-dropdown trigger="click" placement="bottom-end" @command="onCommand">
    <button type="button" class="user-btn" :aria-label="t('common.layout.userMenu')" :title="t('common.layout.userMenu')">
      <span class="avatar"><User :size="16" aria-hidden="true" /></span>
      <ChevronDown :size="14" aria-hidden="true" />
    </button>
    <template #dropdown>
      <el-dropdown-menu>
        <li class="user-head" role="presentation">{{ t('common.layout.owner') }}</li>
        <el-dropdown-item command="profile"><User :size="14" aria-hidden="true" />{{ t('common.layout.profile') }}</el-dropdown-item>
        <el-dropdown-item command="settings"><Settings :size="14" aria-hidden="true" />{{ t('common.layout.settings') }}</el-dropdown-item>
        <el-dropdown-item command="logout" divided class="user-logout">
          <LogOut :size="14" aria-hidden="true" />{{ t('common.layout.logout') }}
        </el-dropdown-item>
      </el-dropdown-menu>
    </template>
  </el-dropdown>

  <el-drawer v-model="profileOpen" :title="t('common.layout.profileTitle')" size="360px">
    <dl class="kv">
      <dt>{{ t('common.layout.profileRole') }}</dt>
      <dd>{{ t('common.layout.profileRoleValue') }}</dd>
      <dt>{{ t('common.layout.profileEmail') }}</dt>
      <dd>{{ auth.user?.email ?? '—' }}</dd>
      <dt>{{ t('common.layout.profileSession') }}</dt>
      <dd>{{ t('common.layout.profileSessionValue') }}</dd>
      <dt>{{ t('common.layout.profileAuth') }}</dt>
      <dd>{{ t('common.layout.profileAuthValue') }}</dd>
    </dl>
  </el-drawer>
</template>

<script setup lang="ts">
/** User menu (prototype app.js `[data-user]`): Profile drawer · Settings · Sign out (confirm). */
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useConfirm } from '@/composables/useConfirm'
import { ChevronDown, LogOut, Settings, User } from 'lucide-vue-next'
import { useAuthStore } from '@/stores/auth'
import { LOGIN_PATH } from '@/router/routes'

const { t } = useI18n()
const router = useRouter()
const auth = useAuthStore()
const profileOpen = ref(false)
const confirm = useConfirm()

async function signOut(): Promise<void> {
  const ok = await confirm({
    title: t('common.layout.logout'),
    message: t('common.layout.logoutConfirm'),
    confirmText: t('common.layout.logout')
  })
  if (!ok) return
  await auth.logout()
  // Leaving the shell unmounts it, which also drops every keep-alive page cache.
  await router.replace(LOGIN_PATH)
}

function onCommand(command: string | number | object): void {
  if (command === 'profile') profileOpen.value = true
  else if (command === 'settings') void router.push('/settings/mail')
  else if (command === 'logout') void signOut()
}
</script>

<style scoped>
.user-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 4px;
  border: 0;
  border-radius: var(--radius-sm);
  background: none;
  cursor: pointer;
  color: var(--pcb-text-secondary);
}
.user-btn:hover {
  background: var(--pcb-bg);
}
.avatar {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background: var(--pcb-navy);
  color: #fff;
  display: grid;
  place-items: center;
  font-size: 12px;
  font-weight: 600;
}
.user-head {
  font-size: 11px;
  color: var(--pcb-text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.05em;
  padding: 6px 16px;
  list-style: none;
}
.user-logout {
  color: var(--pcb-danger);
}
.kv {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 8px 16px;
  margin: 0;
  font-size: 13.5px;
}
.kv dt {
  color: var(--pcb-text-secondary);
}
.kv dd {
  margin: 0;
}
</style>

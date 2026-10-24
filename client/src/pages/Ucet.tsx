import { useEffect, useState } from 'react'
import { api } from '@/lib/api'
import type { NewToken, Token } from '@/lib/types'
import { relative } from '@/lib/format'
import { useUser } from '@/lib/user'
import { PasswordForm } from '@/components/PasswordForm'
import { Secret } from '@/components/Secret'
import { isStandalone } from '@/components/InstallPrompt'

function AiConnections() {
  const [tokens, setTokens] = useState<Token[]>([])
  const [name, setName] = useState('')
  const [fresh, setFresh] = useState<NewToken | null>(null)
  const [error, setError] = useState('')

  const load = () => api.tokens().then(setTokens)
  useEffect(() => {
    load()
  }, [])

  const create = async () => {
    setError('')
    try {
      setFresh(await api.createToken(name))
      setName('')
      load()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const revoke = async (t: Token) => {
    if (!confirm(`Zrušit propojení „${t.name}“? Ta AI pak do deníku nic nezapíše.`)) return
    await api.revokeToken(t.id)
    load()
  }

  return (
    <section className="card p-5">
      <h2 className="text-xl font-bold">Propojení s AI</h2>
      <p className="mt-2 text-sm text-warm">
        Svého AI asistenta (Claude, ChatGPT a další) můžete propojit s deníkem. Pak mu stačí říct třeba „zapiš do
        deníku, že jsem volal projektantovi kvůli chodníku“ nebo „co je nového u hřiště?“. Všechno, co zapíše, se
        ukáže pod vaším jménem s označením <em>přes AI</em>. Mazat nemůže.
      </p>

      {fresh ? (
        <div className="mt-4 space-y-4 rounded-md border border-green/30 bg-green-light/50 p-4">
          <p className="text-sm font-semibold text-green-dark">
            Hotovo. Adresu si zkopírujte teď, znovu už ji neuvidíte. Kdo ji zná, může psát vaším jménem.
          </p>
          <Secret label="Adresa konektoru (MCP)" value={fresh.mcpUrl} />
          <div className="text-sm text-warm">
            <p className="font-semibold">Kam ji vložit</p>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              <li>
                <strong>Claude</strong> (web i aplikace): Nastavení → Konektory → Přidat vlastní konektor, vložit adresu.
              </li>
              <li>
                <strong>ChatGPT</strong> a další: v nastavení najděte konektory (MCP), přidejte vlastní s touto adresou,
                bez dalšího ověření.
              </li>
              <li>
                <strong>Claude Code</strong>: <code className="font-mono text-xs">claude mcp add --transport http denik {'<adresa>'}</code>
              </li>
            </ul>
          </div>
          <details className="text-sm text-warm">
            <summary className="cursor-pointer">Pro programátory: REST API</summary>
            <div className="mt-2 space-y-2">
              <Secret label="Token (hlavička Authorization: Bearer …)" value={fresh.token} />
              <p>
                API je na <code className="font-mono">{fresh.apiUrl}</code>, např. <code className="font-mono">GET /items</code>,{' '}
                <code className="font-mono">POST /entries</code>.
              </p>
            </div>
          </details>
          <button className="btn-primary" onClick={() => setFresh(null)}>
            Mám zkopírováno
          </button>
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <input
            className="input sm:flex-1"
            placeholder="Kde ho použijete, např. Claude v mobilu"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && name.trim() && create()}
          />
          <button className="btn-primary" onClick={create} disabled={!name.trim()}>
            Vytvořit propojení
          </button>
        </div>
      )}
      {error && <p className="mt-2 text-sm text-red">{error}</p>}

      {tokens.length > 0 && (
        <ul className="mt-5 divide-y divide-black/5 border-t border-black/5">
          {tokens.map((t) => (
            <li key={t.id} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <div className="font-semibold">{t.name}</div>
                <div className="text-xs text-warm/70">
                  vytvořeno {relative(t.createdAt)} ·{' '}
                  {t.lastUsedAt ? `naposledy použito ${relative(t.lastUsedAt)}` : 'zatím nepoužito'}
                </div>
              </div>
              <button className="text-sm text-warm hover:text-red" onClick={() => revoke(t)}>
                Zrušit
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function PhoneApp() {
  if (isStandalone()) return null
  return (
    <section className="card p-5">
      <h2 className="text-xl font-bold">Deník v telefonu</h2>
      <p className="mt-1 text-sm text-warm">Ikona na ploše, deník se pak otevírá jako aplikace. Nic se neinstaluje z obchodu.</p>
      <dl className="mt-4 space-y-3 text-sm">
        <div>
          <dt className="font-semibold">iPhone (Safari)</dt>
          <dd className="text-warm">Dole klepněte na Sdílet (čtvereček se šipkou), pak Přidat na plochu.</dd>
        </div>
        <div>
          <dt className="font-semibold">Android (Chrome)</dt>
          <dd className="text-warm">Vpravo nahoře klepněte na ⋮, pak Přidat na plochu nebo Instalovat aplikaci.</dd>
        </div>
      </dl>
    </section>
  )
}

export function Ucet() {
  const { me } = useUser()
  const [saved, setSaved] = useState(false)

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold">{me?.name}</h1>
        <p className="text-sm text-warm/70">{me?.email}</p>
      </div>

      <PhoneApp />

      <AiConnections />

      <section className="card p-5">
        <h2 className="text-xl font-bold">Změna hesla</h2>
        <div className="mt-4 max-w-sm">
          {saved ? (
            <p className="text-sm font-semibold text-green-dark">Heslo je změněné.</p>
          ) : (
            <PasswordForm onDone={() => setSaved(true)} />
          )}
        </div>
      </section>
    </div>
  )
}

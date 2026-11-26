import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Loader2,
  MousePointerClick,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import type { GeneratorType } from './utils';
import { useMouseEntropy } from './useMouseEntropy';

interface CodegenApiResponse {
  cod?: string;
  message?: string;
  error?: string;
  erro?: string;
}

const TYPE_OPTIONS: { value: GeneratorType; label: string }[] = [
  { value: 'hex', label: 'Hexadecimal' },
  { value: 'base58', label: 'Base58' },
  { value: 'custom', label: 'Personalizado' },
  { value: 'password', label: 'Senha' },
];

export default function CodegenApp() {
  const [type, setType] = useState<GeneratorType>('hex');
  const [bitLength, setBitLength] = useState(128);
  const [customChars, setCustomChars] = useState(
    'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789',
  );
  const [customFormat, setCustomFormat] = useState('PREFIXO-******-SUFIXO');

  const [passwordLength, setPasswordLength] = useState(16);
  const [includeUppercase, setIncludeUppercase] = useState(true);
  const [includeLowercase, setIncludeLowercase] = useState(true);
  const [includeNumbers, setIncludeNumbers] = useState(true);
  const [includeSpecialChars, setIncludeSpecialChars] = useState(true);
  const [includeCustom, setIncludeCustom] = useState(false);
  const [passwordCustomChars, setPasswordCustomChars] = useState('');

  const [seed, setSeed] = useState('');
  const [result, setResult] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);

  const entropy = useMouseEntropy({
    onSeedReady: (generatedSeed) => {
      setSeed(generatedSeed);
    },
  });

  const handleRecollect = () => {
    setSeed('');
    entropy.reset();
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!result) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    QRCode.toCanvas(canvas, result, {
      width: 220,
      margin: 2,
      errorCorrectionLevel: 'H',
      color: { dark: '#000000', light: '#ffffff' },
    }).catch((err) => console.error('QR generation failed:', err));
  }, [result]);

  const handleGenerate = async () => {
    setError(null);

    const query = new URLSearchParams();
    const body: Record<string, string> = {};
    if (seed.trim()) {
      body.seed = seed.trim();
    }

    if (type === 'hex' || type === 'base58') {
      query.set('modo', type);
      query.set('bits', String(bitLength));
    } else if (type === 'custom') {
      if (!customChars.trim() || !customFormat.trim()) {
        setError('Preencha os campos de caracteres permitidos e formato.');
        return;
      }
      query.set('modo', 'personal');
      body.formato = customFormat;
      body.caracteres = customChars;
    } else if (type === 'password') {
      if (!Number.isInteger(passwordLength) || passwordLength < 1 || passwordLength > 256) {
        setError('A quantidade de caracteres deve ser entre 1 e 256.');
        return;
      }

      const flags: string[] = [];
      if (includeUppercase) flags.push('lma');
      if (includeLowercase) flags.push('lmi');
      if (includeNumbers) flags.push('n');
      if (includeSpecialChars) flags.push('ce');
      if (includeCustom) {
        if (!passwordCustomChars) {
          setError('Informe os caracteres personalizados desejados.');
          return;
        }
        flags.push('cp');
      }

      if (flags.length === 0) {
        setError('Selecione pelo menos um tipo de caractere para gerar a senha.');
        return;
      }

      query.set('modo', 'senha');
      query.set('qtdcarac', String(passwordLength));
      query.set('tipocarac', flags.join(','));
      if (includeCustom && passwordCustomChars) {
        query.set('carp', passwordCustomChars);
      }
    }

    setLoading(true);
    try {
      const response = await fetch(`/api/codegen?${query.toString()}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const data = (await response.json()) as CodegenApiResponse;
      if (!response.ok || !data.cod) {
        throw new Error(data.message || data.error || data.erro || 'Erro ao gerar código.');
      }

      setResult(data.cod);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar código.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Não foi possível copiar para a área de transferência.');
    }
  };

  const inputClass =
    'w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500';

  return (
    <div className="max-w-xl mx-auto">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs space-y-5">
        <div className="text-center space-y-1">
          <h1 className="text-2xl font-bold text-blue-600 dark:text-blue-400">
            Gerador Avançado de Códigos
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Geração via API SamuelLopes + visualização instantânea em QR Code.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {TYPE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setType(opt.value)}
              className={`py-2 px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                type === opt.value
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {(type === 'hex' || type === 'base58') && (
          <div>
            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
              Tamanho em Bits
            </label>
            <select
              value={bitLength}
              onChange={(e) => setBitLength(Number(e.target.value))}
              className={inputClass}
            >
              <option value={16}>16 bits</option>
              <option value={32}>32 bits</option>
              <option value={64}>64 bits</option>
              <option value={128}>128 bits</option>
              <option value={256}>256 bits</option>
            </select>
          </div>
        )}

        {type === 'custom' && (
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Caracteres permitidos
              </label>
              <input
                type="text"
                maxLength={256}
                value={customChars}
                onChange={(e) => setCustomChars(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Formato (use * para caracteres aleatórios)
              </label>
              <input
                type="text"
                maxLength={256}
                value={customFormat}
                onChange={(e) => setCustomFormat(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>
        )}

        {type === 'password' && (
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Quantidade de caracteres
              </label>
              <input
                type="number"
                min={1}
                max={256}
                value={passwordLength}
                onChange={(e) => setPasswordLength(Number(e.target.value))}
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeUppercase}
                  onChange={(e) => setIncludeUppercase(e.target.checked)}
                />
                Letras Maiúsculas
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeLowercase}
                  onChange={(e) => setIncludeLowercase(e.target.checked)}
                />
                Letras Minúsculas
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeNumbers}
                  onChange={(e) => setIncludeNumbers(e.target.checked)}
                />
                Números
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeSpecialChars}
                  onChange={(e) => setIncludeSpecialChars(e.target.checked)}
                />
                Caracteres Especiais
              </label>
              <label className="flex items-center gap-2 cursor-pointer sm:col-span-2">
                <input
                  type="checkbox"
                  checked={includeCustom}
                  onChange={(e) => setIncludeCustom(e.target.checked)}
                />
                Caracteres Personalizados
              </label>
            </div>

            {includeCustom && (
              <input
                type="text"
                maxLength={256}
                placeholder="Seus caracteres: !@#..."
                value={passwordCustomChars}
                onChange={(e) => setPasswordCustomChars(e.target.value)}
                className={inputClass}
              />
            )}
          </div>
        )}

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400">
              Seed (Opcional — entropia adicional)
            </label>
            {(entropy.progress > 0 || entropy.status !== 'collecting' || seed.length > 0) && (
              <button
                type="button"
                onClick={handleRecollect}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Recoletar
              </button>
            )}
          </div>
          <input
            type="text"
            maxLength={256}
            placeholder={
              entropy.status === 'collecting'
                ? 'Mova o mouse para gerar automaticamente ou digite um seed...'
                : 'Seed opcional...'
            }
            value={seed}
            onChange={(e) => {
              setSeed(e.target.value);
              entropy.markManual();
            }}
            className={`${inputClass} ${seed ? 'font-mono text-xs' : ''}`}
          />

          <div className="space-y-1.5 pt-0.5">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              {entropy.status === 'collecting' && (
                <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                  <MousePointerClick className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                  Mova o mouse aleatoriamente para preencher a entropia
                </span>
              )}
              {entropy.status === 'ready' && (
                <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  Entropia concluída — seed automático aplicado
                </span>
              )}
              {entropy.status === 'manual' && (
                <span className="text-slate-500 dark:text-slate-400">
                  Seed manual ativo (coleta automática pausada)
                </span>
              )}

              {entropy.status !== 'manual' && (
                <span
                  className={`font-mono font-semibold tabular-nums shrink-0 ${
                    entropy.status === 'ready'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-blue-600 dark:text-blue-400'
                  }`}
                >
                  {entropy.progress}%
                </span>
              )}
            </div>

            <div
              role="progressbar"
              aria-label="Progresso de entropia do mouse"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={entropy.progress}
              className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"
            >
              <div
                className={`h-full rounded-full transition-all duration-150 ${
                  entropy.status === 'ready'
                    ? 'bg-emerald-500'
                    : entropy.status === 'manual'
                      ? 'bg-slate-400 dark:bg-slate-600'
                      : 'bg-gradient-to-r from-blue-500 to-indigo-500'
                }`}
                style={{ width: `${entropy.progress}%` }}
              />
            </div>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="min-h-14 p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 font-mono text-base font-bold text-blue-600 dark:text-blue-400 break-all flex items-center justify-center text-center">
          {result || <span className="text-slate-400 text-xs font-sans font-normal">Clique em Gerar Código</span>}
        </div>

        <div className="flex justify-center gap-3">
          <button
            type="button"
            disabled={loading}
            onClick={() => void handleGenerate()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-medium cursor-pointer"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            {loading ? 'Gerando...' : 'Gerar Código'}
          </button>
          <button
            type="button"
            disabled={!result}
            onClick={handleCopy}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-sm font-medium cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Copiado!' : 'Copiar'}
          </button>
        </div>

        {result && (
          <div className="flex justify-center pt-2">
            <canvas
              ref={canvasRef}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white p-2"
            />
          </div>
        )}
      </div>
    </div>
  );
}

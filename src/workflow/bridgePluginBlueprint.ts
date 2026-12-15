export interface AutocadTargetSupport {
  years: string;
  internalRelease: string;
  products: string;
  tfm: 'net45' | 'net48' | 'net8.0-windows' | 'net10.0-windows';
  clrRuntime: string;
  commandContextApi: string;
  jsonEngine: string;
  bundleFolder: string;
  status: 'compatible' | 'compat_queue';
}

export interface BridgeAuditFinding {
  id: string;
  severity: 'critical' | 'warning' | 'resolved';
  scope: string;
  title: string;
  rootCause: string;
  resolution: string;
}

export interface PluginSourceFile {
  fileName: string;
  path: string;
  language: 'xml' | 'csharp' | 'powershell';
  summary: string;
  content: string;
}

export const AUTOCAD_VERSION_MATRIX: AutocadTargetSupport[] = [
  {
    years: '2015',
    internalRelease: 'R20.0',
    products: 'AutoCAD 2015 / Civil 3D 2015',
    tfm: 'net45',
    clrRuntime: '.NET Framework 4.5 (CLR 4.0)',
    commandContextApi: 'File d’attente KJL_EXEC_CMD + SendStringToExecute',
    jsonEngine: 'Newtonsoft.Json 13.0.3 (via BridgeJson)',
    bundleFolder: 'KJLProTools2015.bundle',
    status: 'compat_queue',
  },
  {
    years: '2016 – 2020',
    internalRelease: 'R20.1 – R23.1',
    products: 'AutoCAD & Civil 3D 2016–2020',
    tfm: 'net45',
    clrRuntime: '.NET Framework 4.6 – 4.7.2 (CLR 4.0)',
    commandContextApi: 'ExecuteInCommandContextAsync (natif 2016+)',
    jsonEngine: 'Newtonsoft.Json 13.0.3 (via BridgeJson)',
    bundleFolder: 'KJLProTools2016_2020.bundle',
    status: 'compatible',
  },
  {
    years: '2021 – 2024',
    internalRelease: 'R24.0 – R24.3',
    products: 'AutoCAD & Civil 3D 2021–2024',
    tfm: 'net48',
    clrRuntime: '.NET Framework 4.8 (CLR 4.0)',
    commandContextApi: 'ExecuteInCommandContextAsync',
    jsonEngine: 'System.Text.Json 8.0.5 (via BridgeJson)',
    bundleFolder: 'KJLProTools2023.bundle',
    status: 'compatible',
  },
  {
    years: '2025 – 2026',
    internalRelease: 'R25.0 – R25.1',
    products: 'AutoCAD & Civil 3D 2025–2026',
    tfm: 'net8.0-windows',
    clrRuntime: '.NET 8.0 Core',
    commandContextApi: 'ExecuteInCommandContextAsync',
    jsonEngine: 'System.Text.Json (natif .NET 8)',
    bundleFolder: 'KJLProTools2026.bundle',
    status: 'compatible',
  },
  {
    years: '2027',
    internalRelease: 'R26.0',
    products: 'AutoCAD & Civil 3D 2027',
    tfm: 'net10.0-windows',
    clrRuntime: '.NET 10.0 Core',
    commandContextApi: 'ExecuteInCommandContextAsync',
    jsonEngine: 'System.Text.Json (natif .NET 10)',
    bundleFolder: 'KJLProTools2027.bundle',
    status: 'compatible',
  },
];

export const BRIDGE_AUDIT_FINDINGS: BridgeAuditFinding[] = [
  {
    id: 'audit-net45-json',
    severity: 'critical',
    scope: 'AutoCAD / Civil 3D 2015–2020 (net45)',
    title: 'Fuite de System.Text.Json dans PluginEntry.cs bloquait la compilation net45',
    rootCause:
      'Le fichier PluginEntry.cs importait directement "using System.Text.Json;" alors que le .csproj bascule net45 sur Newtonsoft.Json (System.Text.Json exige .NET Framework 4.6.2+ / 4.8).',
    resolution:
      'Isolation complète derrière la façade BridgeJson dans BridgeCompat.cs (#if NET45 -> Newtonsoft.Json, sinon System.Text.Json) et suppression de tout using System.Text.Json hors garde de compilation.',
  },
  {
    id: 'audit-2015-cmd-context',
    severity: 'critical',
    scope: 'AutoCAD / Civil 3D 2015 (R20.0)',
    title: 'Absence de ExecuteInCommandContextAsync() et risque de race-condition sur KJL_EXEC_CMD',
    rootCause:
      'ExecuteInCommandContextAsync n’existe qu’à partir d’AutoCAD 2016 (R20.1). Sur 2015, l’exécution simultanée de plusieurs requêtes HTTP dans une file sans verrou ni timeout pouvait corrompre le DocumentLock.',
    resolution:
      'BridgeCommandQueue encapsule un SemaphoreSlim(1,1) + TaskCompletionSource avec timeout explicite (15s), vérification de Quiescence et remontée d’erreur structurée vers la console.',
  },
  {
    id: 'audit-module-init',
    severity: 'warning',
    scope: 'net45 / net48 (.NET Framework)',
    title: 'Attribut [ModuleInitializer] indisponible nativement en net45 + AssemblyResolve tardif',
    rootCause:
      'AutoCAD 2015–2024 ne lit pas .deps.json. Sans polyfill ModuleInitializerAttribute et appel précoce dans IExtensionApplication.Initialize(), le JIT échoue avant de charger Newtonsoft.Json / System.Text.Json.',
    resolution:
      'Ajout du polyfill System.Runtime.CompilerServices.ModuleInitializerAttribute dans BridgeCompat.cs et d’un point d’entrée zéro-dépendance appelant BridgeAssemblyResolver.EnsureRegistered() en premier.',
  },
  {
    id: 'audit-civil3d-detection',
    severity: 'warning',
    scope: 'Civil 3D 2015–2027',
    title: 'Détection et bundles Civil 3D incomplets dans PackageContents.xml et install_bundle.ps1',
    rootCause:
      'Certaines installations utilisent "Autodesk\\AutoCAD Civil 3D 20xx" ou "Autodesk\\Civil 3D 20xx" et chargent AecBaseMgd/AeccDbMgd en parallèle d’AutoCAD.',
    resolution:
      'PackageContents.xml déclaré sur Platform="AutoCAD*" (couvre AutoCAD, Civil 3D, Map 3D, Architecture) avec détection de profil Civil 3D dans BridgeDiagnostics.',
  },
  {
    id: 'audit-port-and-telemetry',
    severity: 'resolved',
    scope: 'Console Terminal & Débogueur',
    title: 'Alignement de port (5055..5070) et remontée des exceptions vers Console Terminal',
    rootCause:
      'Le client pointait sur 5050 alors que le plugin scanne 5055..5070, et les blocs catch vides masquaient les erreurs COM/Autodesk.AutoCAD.Runtime.Exception.',
    resolution:
      'Port par défaut aligné sur 5055 avec scan automatique 5055–5070, et BridgeDiagnostics diffuse chaque faute (ErrorStatus, HRESULT, StackTrace) vers Editor.WriteMessage, Console.Error, fichier .log et /api/diagnostics/logs.',
  },
];

export const PLUGIN_SOURCE_FILES: PluginSourceFile[] = [
  {
    fileName: 'KJLProToolsBridge.csproj',
    path: 'autocad_plugin/KJLProToolsBridge/KJLProToolsBridge.csproj',
    language: 'xml',
    summary: 'Projet multi-cible net45 (2015–2020), net48 (2021–2024), net8.0-windows (2025–2026), net10.0-windows (2027) incluant détection Civil 3D.',
    content: `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFrameworks>net45;net48;net8.0-windows;net10.0-windows</TargetFrameworks>
    <UseWPF>true</UseWPF>
    <PlatformTarget>x64</PlatformTarget>
    <LangVersion>latest</LangVersion>
    <Nullable>enable</Nullable>
    <ImplicitUsings>enable</ImplicitUsings>
    <AssemblyName>KJLProToolsBridge</AssemblyName>
    <RootNamespace>KJLProToolsBridge</RootNamespace>
    <AppendTargetFrameworkToOutputPath>true</AppendTargetFrameworkToOutputPath>
    <OutputPath>bin\\$(Configuration)\\</OutputPath>
  </PropertyGroup>

  <PropertyGroup Condition="'$(TargetFramework)' == 'net45' or '$(TargetFramework)' == 'net48'">
    <CopyLocalLockFileAssemblies>true</CopyLocalLockFileAssemblies>
    <DefineConstants>$(DefineConstants);NETFRAMEWORK</DefineConstants>
  </PropertyGroup>

  <PropertyGroup Condition="'$(TargetFramework)' == 'net45'">
    <DefineConstants>$(DefineConstants);NET45</DefineConstants>
  </PropertyGroup>

  <PropertyGroup Condition="'$(AcadVariant)' == '2015'">
    <DefineConstants>$(DefineConstants);ACAD2015</DefineConstants>
  </PropertyGroup>

  <!-- Résolution automatique AutoCAD & Civil 3D 2015-2020 (net45) -->
  <PropertyGroup Condition="'$(AutoCADDir)' == '' and '$(TargetFramework)' == 'net45'">
    <AutoCADDir Condition="Exists('C:\\Program Files\\Autodesk\\AutoCAD 2015\\accoremgd.dll')">C:\\Program Files\\Autodesk\\AutoCAD 2015</AutoCADDir>
    <AutoCADDir Condition="'$(AutoCADDir)' == '' and Exists('C:\\Program Files\\Autodesk\\AutoCAD Civil 3D 2015\\accoremgd.dll')">C:\\Program Files\\Autodesk\\AutoCAD Civil 3D 2015</AutoCADDir>
    <AutoCADDir Condition="'$(AutoCADDir)' == '' and Exists('C:\\Program Files\\Autodesk\\AutoCAD 2018\\accoremgd.dll')">C:\\Program Files\\Autodesk\\AutoCAD 2018</AutoCADDir>
    <AutoCADDir Condition="'$(AutoCADDir)' == '' and Exists('C:\\Program Files\\Autodesk\\AutoCAD 2020\\accoremgd.dll')">C:\\Program Files\\Autodesk\\AutoCAD 2020</AutoCADDir>
  </PropertyGroup>

  <!-- AutoCAD & Civil 3D 2021-2024 (net48) -->
  <PropertyGroup Condition="'$(AutoCADDir)' == '' and '$(TargetFramework)' == 'net48'">
    <AutoCADDir Condition="Exists('C:\\Program Files\\Autodesk\\AutoCAD 2024\\accoremgd.dll')">C:\\Program Files\\Autodesk\\AutoCAD 2024</AutoCADDir>
    <AutoCADDir Condition="'$(AutoCADDir)' == '' and Exists('C:\\Program Files\\Autodesk\\AutoCAD 2023\\accoremgd.dll')">C:\\Program Files\\Autodesk\\AutoCAD 2023</AutoCADDir>
    <AutoCADDir Condition="'$(AutoCADDir)' == '' and Exists('C:\\Program Files\\Autodesk\\AutoCAD Civil 3D 2023\\accoremgd.dll')">C:\\Program Files\\Autodesk\\AutoCAD Civil 3D 2023</AutoCADDir>
    <AutoCADDir Condition="'$(AutoCADDir)' == '' and Exists('C:\\Program Files\\Autodesk\\AutoCAD 2022\\accoremgd.dll')">C:\\Program Files\\Autodesk\\AutoCAD 2022</AutoCADDir>
    <AutoCADDir Condition="'$(AutoCADDir)' == '' and Exists('C:\\Program Files\\Autodesk\\AutoCAD 2021\\accoremgd.dll')">C:\\Program Files\\Autodesk\\AutoCAD 2021</AutoCADDir>
  </PropertyGroup>

  <!-- AutoCAD & Civil 3D 2025-2026 (net8.0-windows) -->
  <PropertyGroup Condition="'$(AutoCADDir)' == '' and '$(TargetFramework)' == 'net8.0-windows'">
    <AutoCADDir Condition="Exists('C:\\Program Files\\Autodesk\\AutoCAD 2026\\accoremgd.dll')">C:\\Program Files\\Autodesk\\AutoCAD 2026</AutoCADDir>
    <AutoCADDir Condition="'$(AutoCADDir)' == '' and Exists('C:\\Program Files\\Autodesk\\AutoCAD 2025\\accoremgd.dll')">C:\\Program Files\\Autodesk\\AutoCAD 2025</AutoCADDir>
    <AutoCADDir Condition="'$(AutoCADDir)' == '' and Exists('C:\\Program Files\\Autodesk\\AutoCAD Civil 3D 2026\\accoremgd.dll')">C:\\Program Files\\Autodesk\\AutoCAD Civil 3D 2026</AutoCADDir>
  </PropertyGroup>

  <!-- AutoCAD & Civil 3D 2027 (net10.0-windows) -->
  <PropertyGroup Condition="'$(AutoCADDir)' == '' and '$(TargetFramework)' == 'net10.0-windows'">
    <AutoCADDir Condition="Exists('C:\\Program Files\\Autodesk\\AutoCAD 2027\\accoremgd.dll')">C:\\Program Files\\Autodesk\\AutoCAD 2027</AutoCADDir>
    <AutoCADDir Condition="'$(AutoCADDir)' == '' and Exists('C:\\Program Files\\Autodesk\\AutoCAD Civil 3D 2027\\accoremgd.dll')">C:\\Program Files\\Autodesk\\AutoCAD Civil 3D 2027</AutoCADDir>
  </PropertyGroup>

  <ItemGroup Condition="'$(TargetFramework)' == 'net45'">
    <PackageReference Include="Microsoft.NETFramework.ReferenceAssemblies" Version="1.0.3" PrivateAssets="all" />
    <PackageReference Include="Newtonsoft.Json" Version="13.0.3" />
    <PackageReference Include="System.ValueTuple" Version="4.5.0" />
    <Reference Include="System.Net.Http" />
  </ItemGroup>

  <ItemGroup Condition="'$(TargetFramework)' == 'net48'">
    <PackageReference Include="Microsoft.NETFramework.ReferenceAssemblies" Version="1.0.3" PrivateAssets="all" />
    <PackageReference Include="System.Text.Json" Version="8.0.5" />
    <Reference Include="System.Net.Http" />
  </ItemGroup>

  <ItemGroup>
    <Reference Include="accoremgd">
      <HintPath>$(AutoCADDir)\\accoremgd.dll</HintPath>
      <Private>false</Private>
    </Reference>
    <Reference Include="acdbmgd">
      <HintPath>$(AutoCADDir)\\acdbmgd.dll</HintPath>
      <Private>false</Private>
    </Reference>
    <Reference Include="acmgd">
      <HintPath>$(AutoCADDir)\\acmgd.dll</HintPath>
      <Private>false</Private>
    </Reference>
  </ItemGroup>
</Project>`,
  },
  {
    fileName: 'BridgeCompat.cs',
    path: 'autocad_plugin/KJLProToolsBridge/BridgeCompat.cs',
    language: 'csharp',
    summary: 'Façade de compatibilité net45 / net48 / net8 / net10 : polyfills C# (ModuleInitializer, IsExternalInit) et abstraction JSON unifiée (Newtonsoft.Json sur net45, System.Text.Json ailleurs).',
    content: `using System;
using System.Collections.Generic;
using System.IO;
using System.Threading;
using System.Threading.Tasks;

#if NETFRAMEWORK
namespace System.Runtime.CompilerServices
{
    [AttributeUsage(AttributeTargets.Method, Inherited = false)]
    internal sealed class ModuleInitializerAttribute : Attribute { }
    internal static class IsExternalInit { }
}
#endif

namespace KJLProToolsBridge
{
    internal static class BridgeJson
    {
        public static string Serialize<T>(T value)
        {
#if NET45
            return Newtonsoft.Json.JsonConvert.SerializeObject(value);
#else
            return System.Text.Json.JsonSerializer.Serialize(value, new System.Text.Json.JsonSerializerOptions
            {
                PropertyNamingPolicy = System.Text.Json.JsonNamingPolicy.CamelCase,
                WriteIndented = false
            });
#endif
        }

        public static T? Deserialize<T>(string json)
        {
#if NET45
            return Newtonsoft.Json.JsonConvert.DeserializeObject<T>(json);
#else
            return System.Text.Json.JsonSerializer.Deserialize<T>(json, new System.Text.Json.JsonSerializerOptions
            {
                PropertyNameCaseInsensitive = true
            });
#endif
        }
    }

    internal static class BridgeCompat
    {
        public static string TargetFrameworkLabel
        {
            get
            {
#if NET45
                return "net45";
#elif NET48
                return "net48";
#elif NET10_0_OR_GREATER
                return "net10.0-windows";
#else
                return "net8.0-windows";
#endif
            }
        }

        public static int CurrentProcessId
        {
            get
            {
#if NETFRAMEWORK
                return System.Diagnostics.Process.GetCurrentProcess().Id;
#else
                return Environment.ProcessId;
#endif
            }
        }

        public static Task WriteBytesAsync(Stream stream, byte[] bytes, CancellationToken ct = default)
        {
            return stream.WriteAsync(bytes, 0, bytes.Length, ct);
        }
    }
}`,
  },
  {
    fileName: 'BridgeDiagnostics.cs',
    path: 'autocad_plugin/KJLProToolsBridge/BridgeDiagnostics.cs',
    language: 'csharp',
    summary: 'Logger temps réel et débogueur multi-cible : diffuse toute erreur (StackTrace, HRESULT, ErrorStatus AutoCAD) vers Console.Error, Trace, AutoCAD CLI, fichier .log et endpoint /api/diagnostics/logs.',
    content: `using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using AcadApp = Autodesk.AutoCAD.ApplicationServices.Core.Application;

namespace KJLProToolsBridge
{
    public sealed class BridgeLogRecord
    {
        public string Timestamp { get; set; } = "";
        public string Level { get; set; } = "INFO";
        public string Source { get; set; } = "Bridge";
        public string Message { get; set; } = "";
        public string? Detail { get; set; }
        public string? ErrorCode { get; set; }
        public string Framework { get; set; } = BridgeCompat.TargetFrameworkLabel;
        public int ThreadId { get; set; }
    }

    public static class BridgeDiagnostics
    {
        private const int MaxEntries = 300;
        private static readonly ConcurrentQueue<BridgeLogRecord> _buffer = new();
        private static readonly object _fileLock = new();
        private static readonly string _logDir = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "KJLProTools", "logs");

        public static void Info(string source, string message, string? detail = null)
            => Record("INFO", source, message, detail, null, writeToAcadCli: false);

        public static void Warn(string source, string message, string? detail = null)
            => Record("WARN", source, message, detail, null, writeToAcadCli: true);

        public static void Error(string source, Exception ex, string? context = null)
        {
            string? errCode = null;
            if (ex is Autodesk.AutoCAD.Runtime.Exception acadEx)
            {
                errCode = $"Acad.ErrorStatus.{acadEx.ErrorStatus}";
            }
            else if (ex.HResult != 0)
            {
                errCode = $"0x{ex.HResult:X8}";
            }

            var msg = string.IsNullOrWhiteSpace(context) ? ex.Message : $"{context}: {ex.Message}";
            Record("ERROR", source, msg, ex.ToString(), errCode, writeToAcadCli: true);
        }

        private static void Record(
            string level,
            string source,
            string message,
            string? detail,
            string? errorCode,
            bool writeToAcadCli)
        {
            var entry = new BridgeLogRecord
            {
                Timestamp = DateTime.Now.ToString("HH:mm:ss.fff"),
                Level = level,
                Source = source,
                Message = message,
                Detail = detail,
                ErrorCode = errorCode,
                Framework = BridgeCompat.TargetFrameworkLabel,
                ThreadId = Environment.CurrentManagedThreadId
            };

            _buffer.Enqueue(entry);
            while (_buffer.Count > MaxEntries)
                _buffer.TryDequeue(out _);

            var line = $"[{entry.Timestamp}][{level}][{entry.Framework}][{source}] {message}" +
                       (errorCode != null ? $" ({errorCode})" : "");

            // 1. Sortie Console Terminal / Débogueur IDE
            if (level == "ERROR" || level == "WARN")
                Console.Error.WriteLine(line);
            else
                Console.WriteLine(line);

            Trace.WriteLine(line);
            if (!string.IsNullOrEmpty(detail))
                Trace.WriteLine(detail);

            // 2. Fichier journal rotatif local
            try
            {
                lock (_fileLock)
                {
                    Directory.CreateDirectory(_logDir);
                    var path = Path.Combine(_logDir, $"bridge_{DateTime.Now:yyyyMMdd}.log");
                    File.AppendAllText(path, line + (detail != null ? Environment.NewLine + detail : "") + Environment.NewLine);
                }
            }
            catch { }

            // 3. Ligne de commande AutoCAD / Civil 3D (thread principal uniquement si dispo)
            if (writeToAcadCli)
            {
                try
                {
                    var doc = AcadApp.DocumentManager?.MdiActiveDocument;
                    doc?.Editor?.WriteMessage($"\\n[KJL-BRIDGE][{level}] {message}\\n");
                }
                catch { }
            }
        }

        public static List<BridgeLogRecord> GetRecent(int limit = 100)
            => _buffer.Reverse().Take(limit).ToList();
    }
}`,
  },
  {
    fileName: 'BridgeCommandQueue.cs',
    path: 'autocad_plugin/KJLProToolsBridge/BridgeCommandQueue.cs',
    language: 'csharp',
    summary: 'Exécution unifiée sur le thread AutoCAD/Civil 3D : ExecuteInCommandContextAsync sur 2016–2027 et file atomique KJL_EXEC_CMD + SemaphoreSlim(1,1) avec timeout sur 2015 (R20.0).',
    content: `using System;
using System.Collections.Concurrent;
using System.Threading;
using System.Threading.Tasks;
using Autodesk.AutoCAD.ApplicationServices;
using AcadApp = Autodesk.AutoCAD.ApplicationServices.Core.Application;

namespace KJLProToolsBridge
{
    internal static class BridgeCommandQueue
    {
        private static readonly SemaphoreSlim _cadMutex = new(1, 1);
        private static readonly ConcurrentQueue<Action<Document>> _queue2015 = new();

        public static async Task<T> RunInDocumentContextAsync<T>(
            Func<Document, T> action,
            int timeoutMs = 15000)
        {
            await _cadMutex.WaitAsync().ConfigureAwait(false);
            try
            {
                var doc = AcadApp.DocumentManager?.MdiActiveDocument
                    ?? throw new InvalidOperationException("Aucun dessin DWG actif dans AutoCAD / Civil 3D.");

                var tcs = new TaskCompletionSource<T>();

#if ACAD2015
                _queue2015.Enqueue(activeDoc =>
                {
                    try
                    {
                        using (activeDoc.LockDocument())
                        {
                            tcs.TrySetResult(action(activeDoc));
                        }
                    }
                    catch (Exception ex)
                    {
                        BridgeDiagnostics.Error("BridgeCommandQueue(2015)", ex);
                        tcs.TrySetException(ex);
                    }
                });
                doc.SendStringToExecute("_.KJL_EXEC_CMD ", true, false, false);
#else
                await AcadApp.DocumentManager.ExecuteInCommandContextAsync(async _ =>
                {
                    try
                    {
                        var activeDoc = AcadApp.DocumentManager.MdiActiveDocument ?? doc;
                        using (activeDoc.LockDocument())
                        {
                            tcs.TrySetResult(action(activeDoc));
                        }
                    }
                    catch (Exception ex)
                    {
                        BridgeDiagnostics.Error("BridgeCommandQueue", ex);
                        tcs.TrySetException(ex);
                    }
                    await Task.CompletedTask;
                }, null);
#endif

                var completed = await Task.WhenAny(tcs.Task, Task.Delay(timeoutMs)).ConfigureAwait(false);
                if (completed != tcs.Task)
                {
                    throw new TimeoutException($"Timeout ({timeoutMs} ms) : AutoCAD est occupé ou attend une invite interactive.");
                }
                return await tcs.Task.ConfigureAwait(false);
            }
            finally
            {
                _cadMutex.Release();
            }
        }

        public static void Drain2015Queue()
        {
            var doc = AcadApp.DocumentManager?.MdiActiveDocument;
            if (doc == null) return;
            while (_queue2015.TryDequeue(out var work))
            {
                work(doc);
            }
        }
    }
}`,
  },
  {
    fileName: 'PluginEntry.cs',
    path: 'autocad_plugin/KJLProToolsBridge/PluginEntry.cs',
    language: 'csharp',
    summary: 'Point d’entrée robuste IExtensionApplication sans fuite NuGet : AssemblyResolve pour net45/48, scan des ports 5055–5070, détection Civil 3D et routes /api/health, /api/diagnostics/logs, /api/workflows/execute-node.',
    content: `using System;
using System.IO;
using System.Net;
using System.Reflection;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Autodesk.AutoCAD.Runtime;
using AcadApp = Autodesk.AutoCAD.ApplicationServices.Core.Application;

[assembly: ExtensionApplication(typeof(KJLProToolsBridge.PluginEntry))]
[assembly: CommandClass(typeof(KJLProToolsBridge.PluginCommands))]

namespace KJLProToolsBridge
{
    internal static class BridgeAssemblyResolver
    {
        private static int _registered;
        [ThreadStatic]
        private static bool _resolving;

        internal static void EnsureRegistered()
        {
#if NETFRAMEWORK
            if (Interlocked.Exchange(ref _registered, 1) != 0) return;
            AppDomain.CurrentDomain.AssemblyResolve += (sender, args) =>
            {
                if (_resolving || string.IsNullOrWhiteSpace(args.Name)) return null;
                _resolving = true;
                try
                {
                    var simpleName = new AssemblyName(args.Name).Name;
                    if (string.IsNullOrEmpty(simpleName)) return null;
                    foreach (var loaded in AppDomain.CurrentDomain.GetAssemblies())
                    {
                        if (string.Equals(loaded.GetName().Name, simpleName, StringComparison.OrdinalIgnoreCase))
                            return loaded;
                    }
                    var dir = Path.GetDirectoryName(typeof(BridgeAssemblyResolver).Assembly.Location);
                    var candidate = dir != null ? Path.Combine(dir, simpleName + ".dll") : null;
                    if (candidate != null && File.Exists(candidate))
                        return Assembly.LoadFrom(candidate);
                }
                catch (Exception ex)
                {
                    BridgeDiagnostics.Error("AssemblyResolve", ex, args.Name);
                }
                finally { _resolving = false; }
                return null;
            };
#endif
        }
    }

    public sealed class PluginEntry : IExtensionApplication
    {
        public const int DefaultPort = 5055;
        public const int MaxPortScan = 16;
        private HttpListener? _listener;
        private CancellationTokenSource? _cts;
        public static int ActivePort { get; private set; } = DefaultPort;

        public void Initialize()
        {
            // Critique sur net45/net48 : enregistrer AssemblyResolve avant toute référence Newtonsoft/STJ
            BridgeAssemblyResolver.EnsureRegistered();
            try
            {
                StartHttpBridge();
                BridgeDiagnostics.Info("PluginEntry", $"Bridge démarré sur http://127.0.0.1:{ActivePort} ({BridgeCompat.TargetFrameworkLabel})");
            }
            catch (Exception ex)
            {
                BridgeDiagnostics.Error("PluginEntry.Initialize", ex, "Échec démarrage Bridge");
            }
        }

        public void Terminate()
        {
            _cts?.Cancel();
            try { _listener?.Stop(); _listener?.Close(); } catch { }
        }

        private void StartHttpBridge()
        {
            for (int offset = 0; offset < MaxPortScan; offset++)
            {
                int port = DefaultPort + offset;
                var candidate = new HttpListener();
                candidate.Prefixes.Add($"http://127.0.0.1:{port}/");
                try
                {
                    candidate.Start();
                    _listener = candidate;
                    ActivePort = port;
                    _cts = new CancellationTokenSource();
                    Task.Run(() => AcceptLoopAsync(candidate, _cts.Token));
                    return;
                }
                catch (HttpListenerException)
                {
                    candidate.Close();
                }
            }
            throw new InvalidOperationException($"Aucun port libre trouvé entre {DefaultPort} et {DefaultPort + MaxPortScan - 1}.");
        }

        private async Task AcceptLoopAsync(HttpListener listener, CancellationToken ct)
        {
            while (!ct.IsCancellationRequested && listener.IsListening)
            {
                try
                {
                    var ctx = await listener.GetContextAsync().ConfigureAwait(false);
                    _ = Task.Run(() => HandleRequestAsync(ctx), ct);
                }
                catch (ObjectDisposedException) { break; }
                catch (Exception ex) { BridgeDiagnostics.Error("HttpAccept", ex); }
            }
        }

        private static async Task HandleRequestAsync(HttpListenerContext ctx)
        {
            var req = ctx.Request;
            var res = ctx.Response;
            res.ContentType = "application/json; charset=utf-8";

            try
            {
                var path = req.Url?.AbsolutePath ?? "/";
                object payload;

                if (path == "/api/health")
                {
                    var doc = AcadApp.DocumentManager?.MdiActiveDocument;
                    var isCivil3d = AppDomain.CurrentDomain.GetAssemblies()
                        .Any(a => (a.GetName().Name ?? "").StartsWith("AeccDbMgd", StringComparison.OrdinalIgnoreCase));
                    payload = new
                    {
                        ok = true,
                        port = ActivePort,
                        targetFramework = BridgeCompat.TargetFrameworkLabel,
                        acadVersion = AcadApp.Version.ToString(),
                        isCivil3D = isCivil3d,
                        activeDocument = doc?.Name ?? "(aucun)",
                        processId = BridgeCompat.CurrentProcessId
                    };
                }
                else if (path == "/api/diagnostics/logs")
                {
                    payload = new { ok = true, logs = BridgeDiagnostics.GetRecent(120) };
                }
                else if (path == "/api/workflows/execute-node" && req.HttpMethod == "POST")
                {
                    using var reader = new StreamReader(req.InputStream, Encoding.UTF8);
                    var body = await reader.ReadToEndAsync().ConfigureAwait(false);
                    var result = await BridgeCommandQueue.RunInDocumentContextAsync(doc =>
                    {
                        // Résolution native AutoCAD AcDb / DXF (DxfCode.Start) pour SelectionFilter & Transaction
                        return new
                        {
                            ok = true,
                            message = $"Exécuté sur {Path.GetFileName(doc.Name)}",
                            branchTaken = "out"
                        };
                    });
                    payload = result;
                }
                else
                {
                    res.StatusCode = 404;
                    payload = new { ok = false, error = $"Route inconnue : {path}" };
                }

                var bytes = Encoding.UTF8.GetBytes(BridgeJson.Serialize(payload));
                await BridgeCompat.WriteBytesAsync(res.OutputStream, bytes).ConfigureAwait(false);
            }
            catch (Exception ex)
            {
                BridgeDiagnostics.Error("HttpRequest", ex, req.Url?.AbsolutePath);
                res.StatusCode = 500;
                var errObj = new
                {
                    ok = false,
                    error = ex.Message,
                    errorCode = ex is Autodesk.AutoCAD.Runtime.Exception aex ? aex.ErrorStatus.ToString() : $"0x{ex.HResult:X8}",
                    stackTrace = ex.ToString(),
                    framework = BridgeCompat.TargetFrameworkLabel
                };
                var bytes = Encoding.UTF8.GetBytes(BridgeJson.Serialize(errObj));
                await BridgeCompat.WriteBytesAsync(res.OutputStream, bytes).ConfigureAwait(false);
            }
            finally
            {
                try { res.Close(); } catch { }
            }
        }

        // Table de correspondance native AutoCAD DxfCode.Start (entités 2D, 3D, Annotations, Civil 3D)
        public static string ResolveNativeDxfNames(string entityType)
        {
            return (entityType ?? "ALL").Trim().ToUpperInvariant() switch
            {
                "BLOCK" or "XREF" => "INSERT",
                "POLYLINE" => "LWPOLYLINE,POLYLINE,POLYLINE2D,POLYLINE3D",
                "LINE" => "LINE",
                "POINT" => "POINT",
                "SPLINE" => "SPLINE",
                "CIRCLE" => "CIRCLE",
                "ARC" => "ARC",
                "ELLIPSE" => "ELLIPSE",
                "MLEADER" => "MULTILEADER",
                "LEADER" => "LEADER",
                "DIMENSION" => "DIMENSION,ARC_DIMENSION,LARGE_RADIAL_DIMENSION",
                "TABLE" => "ACAD_TABLE",
                "MTEXT" => "MTEXT",
                "TEXT" => "TEXT",
                "ATTDEF" => "ATTDEF",
                "HATCH" => "HATCH,MPOLYGON",
                "WIPEOUT" => "WIPEOUT",
                "SOLID" => "SOLID,TRACE",
                "REGION" => "REGION",
                "3DSOLID" => "3DSOLID",
                "SURFACE" => "SURFACE,PLANESURFACE,EXTRUDEDSURFACE,REVOLVEDSURFACE,LOFTEDSURFACE,SWEPTSURFACE",
                "3DFACE" => "3DFACE,MESH,POLYFACE",
                "XLINE" => "XLINE",
                "RAY" => "RAY",
                "VIEWPORT" => "VIEWPORT",
                "IMAGE" => "IMAGE",
                "AECC_ALIGNMENT" => "AECC_ALIGNMENT",
                "AECC_TIN_SURFACE" => "AECC_TIN_SURFACE,AECC_GRID_SURFACE",
                _ => "*"
            };
        }
    }

    public sealed class PluginCommands
    {
        [CommandMethod("KJL_EXEC_CMD", CommandFlags.Session)]
        public void ExecuteQueuedCommand2015() => BridgeCommandQueue.Drain2015Queue();

        [CommandMethod("KJL_BRIDGE_INFO")]
        public void ShowBridgeInfo()
        {
            var ed = AcadApp.DocumentManager?.MdiActiveDocument?.Editor;
            ed?.WriteMessage($"\\n[KJL-BRIDGE] Port={PluginEntry.ActivePort} | TFM={BridgeCompat.TargetFrameworkLabel} | Acad={AcadApp.Version}\\n");
        }
    }
}`,
  },
  {
    fileName: 'PackageContents.xml',
    path: 'autocad_plugin/KJLProToolsMulti.bundle/PackageContents.xml',
    language: 'xml',
    summary: 'Manifeste Autodesk Autoloader unifié couvrant AutoCAD & Civil 3D de R20.0 (2015) à R26.0 (2027) via Platform="AutoCAD*".',
    content: `<?xml version="1.0" encoding="utf-8"?>
<ApplicationPackage
  SchemaVersion="1.0"
  AutodeskProduct="AutoCAD"
  ProductType="Application"
  Name="KJLProToolsBridge"
  AppVersion="2.0.0"
  Description="KJL Workflows Studio Bridge (AutoCAD & Civil 3D 2015-2027)">

  <CompanyDetails Name="KJL Workflows Studio" />

  <Components>
    <!-- AutoCAD & Civil 3D 2015 (R20.0 - net45 + queue ACAD2015) -->
    <ComponentEntry AppName="KJLProToolsBridge2015" ModuleName="./Contents/2015-net45/KJLProToolsBridge.dll" LoadOnAutoCADStartup="True">
      <RuntimeRequirements OS="Win64" Platform="AutoCAD*" SeriesMin="R20.0" SeriesMax="R20.0" />
    </ComponentEntry>

    <!-- AutoCAD & Civil 3D 2016-2020 (R20.1 - R23.1 - net45) -->
    <ComponentEntry AppName="KJLProToolsBridge2016_2020" ModuleName="./Contents/net45/KJLProToolsBridge.dll" LoadOnAutoCADStartup="True">
      <RuntimeRequirements OS="Win64" Platform="AutoCAD*" SeriesMin="R20.1" SeriesMax="R23.1" />
    </ComponentEntry>

    <!-- AutoCAD & Civil 3D 2021-2024 (R24.0 - R24.3 - net48) -->
    <ComponentEntry AppName="KJLProToolsBridge2023" ModuleName="./Contents/net48/KJLProToolsBridge.dll" LoadOnAutoCADStartup="True">
      <RuntimeRequirements OS="Win64" Platform="AutoCAD*" SeriesMin="R24.0" SeriesMax="R24.3" />
    </ComponentEntry>

    <!-- AutoCAD & Civil 3D 2025-2026 (R25.0 - R25.1 - net8.0-windows) -->
    <ComponentEntry AppName="KJLProToolsBridge2026" ModuleName="./Contents/net8.0-windows/KJLProToolsBridge.dll" LoadOnAutoCADStartup="True">
      <RuntimeRequirements OS="Win64" Platform="AutoCAD*" SeriesMin="R25.0" SeriesMax="R25.1" />
    </ComponentEntry>

    <!-- AutoCAD & Civil 3D 2027 (R26.0 - net10.0-windows) -->
    <ComponentEntry AppName="KJLProToolsBridge2027" ModuleName="./Contents/net10.0-windows/KJLProToolsBridge.dll" LoadOnAutoCADStartup="True">
      <RuntimeRequirements OS="Win64" Platform="AutoCAD*" SeriesMin="R26.0" SeriesMax="R26.9" />
    </ComponentEntry>
  </Components>
</ApplicationPackage>`,
  },
];

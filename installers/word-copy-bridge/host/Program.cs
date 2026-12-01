using System.Diagnostics;
using System.Net;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Server.Kestrel.Https;
using Microsoft.Extensions.FileProviders;
using Microsoft.Win32;

internal static class Program
{
    private const string AddInId = "7f5dbbaa-40af-4a89-a0f7-a2397e9e3404";
    private const string AddInValue = "GhashamWordCopy";
    private const int Port = 43871;
    private static readonly string AppDirectory = GetAppDirectory();
    private static readonly string WebRoot = Path.Combine(AppDirectory, "wwwroot");
    private static readonly string ManifestPath = Path.Combine(AppDirectory, "GhashamWordCopy.xml");
    private static readonly string CertificatePath = Path.Combine(AppDirectory, "localhost.cer");
    private static readonly string CertificatePemPath = Path.Combine(AppDirectory, "localhost.pem");
    private static readonly string PrivateKeyPath = Path.Combine(AppDirectory, "localhost-key.pem");
    private static readonly string DeveloperRegistryPath = @"Software\Microsoft\Office\16.0\WEF\Developer";
    private static readonly string RunRegistryPath = @"Software\Microsoft\Windows\CurrentVersion\Run";

    private static async Task<int> Main(string[] args)
    {
        var command = args.FirstOrDefault()?.ToLowerInvariant() ?? "setup-ui";
        try
        {
            return command switch
            {
                "--serve" => await ServeAsync(),
                "--install-local" => InstallLocal(),
                "--uninstall-local" => UninstallLocal(),
                "--uninstall" => UninstallFromUi(),
                _ => InstallFromUi(),
            };
        }
        catch (Exception error)
        {
            Console.Error.WriteLine(error);
            try
            {
                Directory.CreateDirectory(AppDirectory);
                File.AppendAllText(Path.Combine(AppDirectory, "install.log"), $"{DateTimeOffset.UtcNow:O} {error}\n", Encoding.UTF8);
            }
            catch { }
            ShowMessage($"تعذّر إكمال الإجراء.\n\n{error.Message}", "منصة أ. غشام", 0x00000010 | 0x00040000);
            return 1;
        }
    }

    private static int InstallFromUi()
    {
        var answer = ShowMessage(
            "نعم: تثبيت إضافة نسخ السؤال محليًا في Word.\nلا: إزالة الإضافة المثبّتة من هذا الجهاز.\n\nيعمل محرر الإضافة من جهازك فقط، وتبقى الأسئلة والمعادلات على جهازك.",
            "النسخ من Word إلى منصة أ. غشام",
            0x00000004 | 0x00000020 | 0x00040000);
        if (answer == 6)
        {
            var currentExecutable = Environment.ProcessPath ?? throw new InvalidOperationException("تعذّر تحديد ملف التثبيت.");
            Directory.CreateDirectory(AppDirectory);
            var installedExecutable = Path.Combine(AppDirectory, "GhashamWordCopyHost.exe");
            if (!Path.GetFullPath(currentExecutable).Equals(Path.GetFullPath(installedExecutable), StringComparison.OrdinalIgnoreCase))
                File.Copy(currentExecutable, installedExecutable, overwrite: true);
            var start = Process.Start(new ProcessStartInfo(installedExecutable, "--install-local") { UseShellExecute = true });
            start?.WaitForExit();
            if (start?.ExitCode != 0) throw new InvalidOperationException("تعذّر إعداد الإضافة. أعد تشغيل المثبّت ثم حاول مجددًا.");
            ShowMessage("اكتمل التثبيت. أغلق Word وافتحه مجددًا، ثم اختر «نسخ السؤال» من الشريط الرئيسي.", "تم التثبيت", 0x00000040 | 0x00040000);
            return 0;
        }
        if (answer == 7) return UninstallLocal();
        return 0;
    }

    private static int InstallLocal()
    {
        Directory.CreateDirectory(AppDirectory);
        SetPrivatePermissions(AppDirectory, directory: true);
        ExtractResource("GhashamWordCopy.word-copy-bridge.taskpane.html", Path.Combine(WebRoot, "word-copy-bridge", "taskpane.html"));
        ExtractResource("GhashamWordCopy.word-copy-bridge.taskpane.js", Path.Combine(WebRoot, "word-copy-bridge", "taskpane.js"));
        ExtractResource("GhashamWordCopy.word-copy-bridge.index.html", Path.Combine(WebRoot, "word-copy-bridge", "index.html"));
        ExtractResource("GhashamWordCopy.word-copy-bridge.icon.png", Path.Combine(WebRoot, "word-copy-bridge", "icon.png"));
        ExtractResource("GhashamWordCopy.word-copy-bridge.icon-16.png", Path.Combine(WebRoot, "word-copy-bridge", "icon-16.png"));
        ExtractResource("GhashamWordCopy.word-copy-bridge.icon-32.png", Path.Combine(WebRoot, "word-copy-bridge", "icon-32.png"));
        ExtractResource("GhashamWordCopy.word-copy-bridge.icon-80.png", Path.Combine(WebRoot, "word-copy-bridge", "icon-80.png"));
        ExtractResource("GhashamWordCopy.manifest.xml", ManifestPath);
        EnsureCertificateAndTrust();
        RegisterInWord();
        RegisterAtLogin();
        StartServer();
        return 0;
    }

    private static void EnsureCertificateAndTrust()
    {
        if (!File.Exists(CertificatePath) || !File.Exists(CertificatePemPath) || !File.Exists(PrivateKeyPath))
        {
            using var rsa = RSA.Create(2048);
            var request = new CertificateRequest("CN=localhost", rsa, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1);
            request.CertificateExtensions.Add(new X509BasicConstraintsExtension(false, false, 0, true));
            request.CertificateExtensions.Add(new X509KeyUsageExtension(X509KeyUsageFlags.DigitalSignature | X509KeyUsageFlags.KeyEncipherment, false));
            var names = new SubjectAlternativeNameBuilder();
            names.AddDnsName("localhost");
            names.AddIpAddress(IPAddress.Loopback);
            names.AddIpAddress(IPAddress.IPv6Loopback);
            request.CertificateExtensions.Add(names.Build());
            var now = DateTimeOffset.UtcNow;
            using var certificate = request.CreateSelfSigned(now.AddMinutes(-5), now.AddYears(3));
            File.WriteAllBytes(CertificatePath, certificate.Export(X509ContentType.Cert));
            File.WriteAllText(CertificatePemPath, certificate.ExportCertificatePem(), Encoding.ASCII);
            File.WriteAllText(PrivateKeyPath, rsa.ExportPkcs8PrivateKeyPem(), Encoding.ASCII);
            SetPrivatePermissions(CertificatePath, directory: false);
            SetPrivatePermissions(CertificatePemPath, directory: false);
            SetPrivatePermissions(PrivateKeyPath, directory: false);
        }

        using var serverCertificate = X509Certificate2.CreateFromPemFile(CertificatePemPath, PrivateKeyPath);
        if (OperatingSystem.IsWindows())
        {
            using var rootStore = new X509Store(StoreName.Root, StoreLocation.CurrentUser);
            rootStore.Open(OpenFlags.ReadWrite);
            var found = rootStore.Certificates.Find(X509FindType.FindByThumbprint, serverCertificate.Thumbprint, validOnly: false);
            if (found.Count == 0) rootStore.Add(new X509Certificate2(CertificatePath));
        }
        else if (OperatingSystem.IsMacOS())
        {
            var keychain = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Library/Keychains/login.keychain-db");
            RunSecurityCommand("add-trusted-cert", "-r", "trustRoot", "-p", "ssl", "-s", "localhost", "-k", keychain, CertificatePath);
        }
    }

    private static void RegisterInWord()
    {
        if (OperatingSystem.IsWindows())
        {
            using var developer = Registry.CurrentUser.CreateSubKey(DeveloperRegistryPath, writable: true)
                ?? throw new InvalidOperationException("تعذّر إضافة زر النسخ إلى Word.");
            developer.SetValue(AddInValue, ManifestPath, RegistryValueKind.String);
            using var uninstall = Registry.CurrentUser.CreateSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\GhashamWordCopy", writable: true);
            uninstall?.SetValue("DisplayName", "نسخ الأسئلة من Word – منصة أ. غشام", RegistryValueKind.String);
            uninstall?.SetValue("UninstallString", $"\"{Environment.ProcessPath}\" --uninstall", RegistryValueKind.String);
        }
        else if (OperatingSystem.IsMacOS())
        {
            var wordAddins = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Library/Containers/com.microsoft.Word/Data/Documents/wef");
            Directory.CreateDirectory(wordAddins);
            File.Copy(ManifestPath, Path.Combine(wordAddins, "GhashamWordCopy.xml"), overwrite: true);
        }
    }

    private static void RegisterAtLogin()
    {
        if (OperatingSystem.IsWindows())
        {
            using var run = Registry.CurrentUser.CreateSubKey(RunRegistryPath, writable: true)
                ?? throw new InvalidOperationException("تعذّر تشغيل محرر النسخ عند تسجيل الدخول.");
            run.SetValue("GhashamWordCopyHost", $"\"{Environment.ProcessPath}\" --serve", RegistryValueKind.String);
        }
        else if (OperatingSystem.IsMacOS())
        {
            var userHome = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
            var launchAgents = Path.Combine(userHome, "Library/LaunchAgents");
            Directory.CreateDirectory(launchAgents);
            var plist = Path.Combine(launchAgents, "cc.ghasham.wordcopy.plist");
            var executable = Environment.ProcessPath ?? throw new InvalidOperationException("تعذّر تحديد ملف محرر النسخ.");
            var contents = $"""
                <?xml version="1.0" encoding="UTF-8"?>
                <!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
                <plist version="1.0"><dict><key>Label</key><string>cc.ghasham.wordcopy</string><key>ProgramArguments</key><array><string>{SecurityElementEscape(executable)}</string><string>--serve</string></array><key>EnvironmentVariables</key><dict><key>DOTNET_ROOT</key><string>{SecurityElementEscape(AppDirectory)}</string><key>DOTNET_MULTILEVEL_LOOKUP</key><string>0</string><key>GHASHAM_WORDCOPY_HOME</key><string>{SecurityElementEscape(AppDirectory)}</string></dict><key>RunAtLoad</key><true/><key>KeepAlive</key><true/><key>StandardOutPath</key><string>/tmp/ghasham-word-copy.log</string><key>StandardErrorPath</key><string>/tmp/ghasham-word-copy.log</string></dict></plist>
                """;
            File.WriteAllText(plist, contents, Encoding.UTF8);
        }
    }

    private static void StartServer()
    {
        foreach (var process in Process.GetProcessesByName("GhashamWordCopyHost"))
        {
            if (process.Id != Environment.ProcessId) return;
        }

        var executable = Environment.ProcessPath ?? throw new InvalidOperationException("تعذّر تشغيل محرر النسخ المحلي.");
        var start = new ProcessStartInfo(executable, "--serve") { UseShellExecute = false, CreateNoWindow = true };
        start.Environment["GHASHAM_WORDCOPY_HOME"] = AppDirectory;
        if (OperatingSystem.IsMacOS())
        {
            start.Environment["DOTNET_ROOT"] = AppDirectory;
            start.Environment["DOTNET_MULTILEVEL_LOOKUP"] = "0";
        }
        _ = Process.Start(start) ?? throw new InvalidOperationException("تعذّر تشغيل محرر النسخ المحلي.");
    }

    private static async Task<int> ServeAsync()
    {
        if (!File.Exists(CertificatePemPath) || !File.Exists(PrivateKeyPath)) return 2;
        var certificate = X509Certificate2.CreateFromPemFile(CertificatePemPath, PrivateKeyPath);
        var builder = WebApplication.CreateBuilder();
        builder.WebHost.ConfigureKestrel(options => options.ListenLocalhost(Port, listen => listen.UseHttps(certificate)));
        var app = builder.Build();
        app.Use(async (context, next) =>
        {
            context.Response.Headers.CacheControl = "no-store";
            context.Response.Headers.XContentTypeOptions = "nosniff";
            await next();
        });
        app.UseStaticFiles(new StaticFileOptions { FileProvider = new PhysicalFileProvider(WebRoot) });
        app.MapGet("/", () => Results.Redirect("/word-copy-bridge/"));
        await app.RunAsync();
        return 0;
    }

    private static int UninstallFromUi()
    {
        if (ShowMessage("إزالة إضافة نسخ السؤال ومحررها المحلي من هذا الجهاز؟", "إزالة الإضافة", 0x00000004 | 0x00000020 | 0x00040000) != 6) return 0;
        return UninstallLocal();
    }

    private static int UninstallLocal()
    {
        if (OperatingSystem.IsWindows())
        {
            using (var developer = Registry.CurrentUser.OpenSubKey(DeveloperRegistryPath, writable: true)) developer?.DeleteValue(AddInValue, throwOnMissingValue: false);
            using (var run = Registry.CurrentUser.OpenSubKey(RunRegistryPath, writable: true)) run?.DeleteValue("GhashamWordCopyHost", throwOnMissingValue: false);
            Registry.CurrentUser.DeleteSubKeyTree(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\GhashamWordCopy", throwOnMissingSubKey: false);
            StopServer();
            if (File.Exists(CertificatePath))
            {
                using var rootStore = new X509Store(StoreName.Root, StoreLocation.CurrentUser);
                rootStore.Open(OpenFlags.ReadWrite);
                using var certificate = new X509Certificate2(CertificatePath);
                foreach (var item in rootStore.Certificates.Find(X509FindType.FindByThumbprint, certificate.Thumbprint, validOnly: false)) rootStore.Remove(item);
            }
            if (File.Exists(ManifestPath)) File.Delete(ManifestPath);
        }
        else if (OperatingSystem.IsMacOS())
        {
            StopServer();
            var home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
            var manifest = Path.Combine(home, "Library/Containers/com.microsoft.Word/Data/Documents/wef/GhashamWordCopy.xml");
            var launchAgent = Path.Combine(home, "Library/LaunchAgents/cc.ghasham.wordcopy.plist");
            if (File.Exists(launchAgent))
            {
                var uid = RunCommand("/usr/bin/id", "-u").Trim();
                if (!string.IsNullOrWhiteSpace(uid)) RunCommand("/bin/launchctl", true, "bootout", $"gui/{uid}", launchAgent);
            }
            StopServer();
            if (File.Exists(manifest)) File.Delete(manifest);
            if (File.Exists(launchAgent)) File.Delete(launchAgent);
            if (File.Exists(CertificatePath)) RunSecurityCommand("remove-trusted-cert", CertificatePath);
            if (File.Exists(ManifestPath)) File.Delete(ManifestPath);
        }
        if (OperatingSystem.IsWindows()) ScheduleWindowsCleanup();
        ShowMessage("تمت إزالة زر Word. أعد تشغيل Word لإخفائه.", "تمت الإزالة", 0x00000040 | 0x00040000);
        return 0;
    }

    private static void ScheduleWindowsCleanup()
    {
        var cleanupPath = Path.Combine(Path.GetTempPath(), $"ghasham-word-copy-remove-{Guid.NewGuid():N}.cmd");
        var target = AppDirectory.Replace("%", "%%").Replace("\"", "\"");
        var cleanup = $"@echo off\r\n:wait\r\ntasklist /FI \"IMAGENAME eq GhashamWordCopyHost.exe\" /FI \"PID ne {Environment.ProcessId}\" | find /I \"GhashamWordCopyHost.exe\" >nul\r\nif not errorlevel 1 (timeout /t 1 /nobreak >nul & goto wait)\r\nrmdir /s /q \"{target}\"\r\ndel /q \"%~f0\"\r\n";
        File.WriteAllText(cleanupPath, cleanup, Encoding.ASCII);
        Process.Start(new ProcessStartInfo("cmd.exe", $"/c \"{cleanupPath}\"") { UseShellExecute = false, CreateNoWindow = true });
    }

    private static void StopServer()
    {
        foreach (var process in Process.GetProcessesByName("GhashamWordCopyHost"))
        {
            if (process.Id == Environment.ProcessId) continue;
            try { process.Kill(entireProcessTree: true); } catch { }
        }
    }

    private static void ExtractResource(string resourceName, string outputPath)
    {
        using var resource = typeof(Program).Assembly.GetManifestResourceStream(resourceName)
            ?? throw new FileNotFoundException($"ملف الإضافة غير موجود: {resourceName}");
        Directory.CreateDirectory(Path.GetDirectoryName(outputPath)!);
        using var output = File.Create(outputPath);
        resource.CopyTo(output);
    }

    private static string GetAppDirectory()
    {
        var overrideHome = Environment.GetEnvironmentVariable("GHASHAM_WORDCOPY_HOME");
        if (!string.IsNullOrWhiteSpace(overrideHome)) return overrideHome;
        var basePath = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        if (OperatingSystem.IsMacOS()) basePath = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Library/Application Support");
        return Path.Combine(basePath, "Ghasham", "WordCopy");
    }

    private static void SetPrivatePermissions(string path, bool directory)
    {
        if (!OperatingSystem.IsMacOS() && !OperatingSystem.IsLinux()) return;
        var mode = directory
            ? UnixFileMode.UserRead | UnixFileMode.UserWrite | UnixFileMode.UserExecute
            : UnixFileMode.UserRead | UnixFileMode.UserWrite;
        File.SetUnixFileMode(path, mode);
    }

    private static void RunSecurityCommand(params string[] arguments)
    {
        RunCommand("/usr/bin/security", arguments);
    }

    private static string RunCommand(string fileName, params string[] arguments) => RunCommand(fileName, false, arguments);

    private static string RunCommand(string fileName, bool allowFailure, params string[] arguments)
    {
        var start = new ProcessStartInfo(fileName) { UseShellExecute = false, RedirectStandardError = true, RedirectStandardOutput = true };
        foreach (var argument in arguments) start.ArgumentList.Add(argument);
        using var process = Process.Start(start) ?? throw new InvalidOperationException("تعذّر إعداد اتصال Word المحلي الآمن.");
        var output = process.StandardOutput.ReadToEnd();
        var error = process.StandardError.ReadToEnd();
        process.WaitForExit();
        if (!allowFailure && process.ExitCode != 0) throw new InvalidOperationException($"تعذّر إعداد اتصال Word المحلي الآمن. {error.Trim()}");
        return output;
    }

    private static string SecurityElementEscape(string value) => value.Replace("&", "&amp;").Replace("<", "&lt;").Replace(">", "&gt;");

    private static int ShowMessage(string text, string title, uint flags) => OperatingSystem.IsWindows() ? NativeMessageBox.Show(IntPtr.Zero, text, title, flags) : 6;

    private static class NativeMessageBox
    {
        [System.Runtime.InteropServices.DllImport("user32.dll", CharSet = System.Runtime.InteropServices.CharSet.Unicode, EntryPoint = "MessageBoxW")]
        internal static extern int Show(IntPtr window, string text, string caption, uint type);
    }
}

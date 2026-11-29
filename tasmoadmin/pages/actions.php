<?php

use TasmoAdmin\Backup\BackupHelper;
use TasmoAdmin\DevicePasswordKeyProvider;
use TasmoAdmin\DeviceRepository;
use TasmoAdmin\Helper\CacheCleanupHelper;
use TasmoAdmin\Helper\FirmwareFolderHelper;
use TasmoAdmin\Helper\SupportedLanguageHelper;
use TasmoAdmin\Sonoff;

$Sonoff = $container->get(Sonoff::class);

if (isset($_POST['removeDevices'], $_POST['ids'])) {
    $deviceRepository = $container->get(DeviceRepository::class);
    $ids = array_map('intval', explode(',', $_POST['ids']));
    $deviceRepository->removeDevices($ids);

    exit;
}

if (isset($_POST['doAjax'])) {
    session_write_close(); // stop blocking other ajax batch
    if (isset($_POST['target'])) {
        $data = $Sonoff->setDeviceValue((int) $_POST['id'], $_POST['field'], $_POST['newvalue']);
    } else {
        $data = $Sonoff->doAjax($_POST['id'], urldecode($_POST['cmnd']));
    }
    header('Content-Type: application/json');
    echo json_encode($data);

    exit;
}

if (isset($_POST['doAjaxAll'])) {
    session_write_close(); // stop blocking other ajax batch
    $ids = isset($_POST['ids']) ? array_map('intval', explode(',', (string) $_POST['ids'])) : [];

    if (isset($_POST['stream'])) {
        header('Content-Type: application/x-ndjson; charset=utf-8');
        header('Cache-Control: no-cache');
        header('X-Accel-Buffering: no');

        // render_raw wraps the page in ob_start(); drop all buffers so each
        // pool result reaches the client as soon as it completes.
        while (ob_get_level() > 0) {
            ob_end_clean();
        }

        $Sonoff->doAjaxAll($ids, static function (int $id, $data): void {
            echo json_encode(['id' => $id, 'data' => $data], JSON_INVALID_UTF8_SUBSTITUTE), "\n";
            flush();
        });

        exit;
    }

    $data = $Sonoff->doAjaxAll($ids);

    header('Content-Type: application/json');
    echo json_encode($data);

    exit;
}

if (isset($_GET['i18n'])) {
    $requestedLang = $_GET['lang'] ?? $lang;
    $supportedLanguages = SupportedLanguageHelper::getSupportedLanguages();
    $language = array_key_exists($requestedLang, $supportedLanguages) ? $requestedLang : $lang;
    $cacheFile = _TMPDIR_.'cache/i18n/json_i18n_'.$language.'.cache.json';

    if (!is_file($cacheFile)) {
        http_response_code(404);
        header('Content-Type: application/json');
        echo json_encode(['error' => 'Language cache not found']);

        exit;
    }

    header('Content-Type: application/json');
    readfile($cacheFile);

    exit;
}

if (isset($_GET['downloadBackup'])) {
    $backup = $container->get(BackupHelper::class);
    $zipPath = $backup->getBackupZipPath();

    if (!is_file($zipPath)) {
        http_response_code(404);

        exit;
    }

    ignore_user_abort(true);
    header('Content-type: application/zip');
    header('Content-Disposition: attachment; filename="tasmota-backup.zip"');
    header('Content-Length: '.filesize($zipPath));
    ob_clean();
    flush();
    readfile($zipPath);
    unlink($zipPath);

    exit;
}

if (isset($_GET['downloadRestore'])) {
    $backup = $container->get(BackupHelper::class);
    $restoreToken = (string) $_GET['downloadRestore'];
    $restorePath = $backup->getRestoreFilePath($restoreToken);
    if (null === $restorePath) {
        http_response_code(404);

        exit;
    }

    header('Content-type: application/octet-stream');
    header('Content-Disposition: attachment; filename="restore.dmp"');
    header('Content-Length: '.filesize($restorePath));
    ob_clean();
    flush();
    readfile($restorePath);
    $backup->deleteRestoreFile($restoreToken);

    exit;
}

if (isset($_POST['clean'])) {
    $what = explode('_', $_POST['clean']);

    if (array_intersect(['sessions', 'i18n'], $what)) {
        CacheCleanupHelper::cleanTargets(_TMPDIR_, $what);
    }

    if (in_array('firmwares', $what)) {
        FirmwareFolderHelper::clean(_DATADIR_.'firmwares/');
    }

    if (in_array('config', $what)) {
        $files = glob(_DATADIR_.'/*'); // get all file names
        foreach ($files as $file) { // iterate files
            if (is_file($file) && (strpos($file, 'MyConfig.json') || strpos($file, 'MyConfig.php'))) {
                @unlink($file);
            } // delete file
        }
        session_destroy();
    }

    if (in_array('devices', $what)) {
        $files = glob(_DATADIR_.'/*'); // get all file names
        foreach ($files as $file) { // iterate files
            if (is_file($file) && strpos($file, 'devices.csv')) {
                @unlink($file);
            } // delete file
        }

        $devicePasswordKeyFile = _DATADIR_.DevicePasswordKeyProvider::SIDECAR_FILENAME;
        if (is_file($devicePasswordKeyFile)) {
            @unlink($devicePasswordKeyFile);
        }
    }

    exit;
}

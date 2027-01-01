<?php

use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Exception\ResourceNotFoundException;
use Symfony\Component\Routing\Exception\MethodNotAllowedException;
use Symfony\Component\Routing\Matcher\UrlMatcher;
use Symfony\Component\Routing\RequestContext;
use TasmoAdmin\Backup\BackupHelper;
use TasmoAdmin\DeviceCredentialException;
use TasmoAdmin\Helper\RequestHelper;
use Whoops\Handler\PrettyPageHandler;
use Whoops\Run;

include_once './includes/bootstrap.php';

function getTitle(string $page, ?string $action = null): string
{
    switch ($page) {
        case 'device_action':
            $title = __('MANAGE_DEVICE', 'PAGE_TITLES');
            if ('add' === $action) {
                $title = __('ADD_DEVICE', 'PAGE_TITLES');
            } elseif ('edit' === $action) {
                $title = __('EDIT_DEVICE', 'PAGE_TITLES');
            }

            break;

        case 'devices':
            $title = __('DEVICES', 'PAGE_TITLES');

            break;

        case 'device_update':
        case 'update_devices':
        case 'upload_form':
        case 'upload':
            $title = __('DEVICE_UPDATE', 'PAGE_TITLES');

            break;

        case 'device_config':
            $title = __('DEVICE_CONFIG', 'PAGE_TITLES');

            break;

        case 'site_config':
            $title = __('SITE_CONFIG', 'PAGE_TITLES');

            break;

        case 'selfupdate':
            $title = __('SITE_SELFUPDATE', 'PAGE_TITLES');

            break;

        default:
            $title = __(strtoupper(str_replace(' ', '_', $page)), 'PAGE_TITLES');
    }

    return $title;
}

function render_template(Request $request): Response
{
    extract($request->attributes->all(), EXTR_SKIP);
    if ('index' === $page) {
        $page = $Config->read('homepage');
    }

    if ('backup' === $page) {
        return new Response('', 302, ['Location' => _BASEURL_.'devices']);
    }

    if (!isset($action)) {
        $action = null;
    }

    $title = getTitle($page, $action);
    ob_start();

    include_once _INCLUDESDIR_.'header.php';

    include sprintf('%s%s.php', _PAGESDIR_, $page);

    include_once _INCLUDESDIR_.'footer.php';

    return new Response(ob_get_clean());
}

function render_raw(Request $request): Response
{
    extract($request->attributes->all(), EXTR_SKIP);
    ob_start();

    include sprintf('%s%s.php', _PAGESDIR_, $page);

    return new Response(ob_get_clean());
}

function createCredentialErrorMessage(DeviceCredentialException $exception): string
{
    $message = 'Device credential storage error. Check the configured password key and stored device data.';
    if (function_exists('__')) {
        $message = __('ERROR_DEVICE_CREDENTIAL_STORAGE', 'DEVICE_ACTIONS');
    }

    return sprintf('%s %s', $message, $exception->getMessage());
}

function renderCredentialErrorPage(DeviceCredentialException $exception): Response
{
    $title = 'Device Credential Storage Error';
    if (function_exists('__')) {
        $title = __('ERROR_DEVICE_CREDENTIAL_STORAGE', 'DEVICE_ACTIONS');
    }

    $dataDir = defined('_DATADIR_') ? _DATADIR_ : 'data/';
    $recovery = sprintf(
        'Recovery: '
        .'<ul>'
        .'<li>The encryption key is stored in <code>%1$s.device-password.key</code> or the <code>TASMO_DEVICE_PASSWORD_KEY</code> environment variable (base64-encoded 32 bytes). If both exist they must match exactly - fix or remove one of them.</li>'
        .'<li>If the key was lost or rotated, restore the original key. Device passwords encrypted with a lost key cannot be recovered: re-enter them in the UI or restore <code>devices.csv</code> from <code>devices.csv.pre-encryption.bak</code> (plaintext backup written before migration) and re-add current passwords.</li>'
        .'<li>To downgrade to a version before 5.1.0, restore <code>%1$sdevices.csv</code> from the plaintext backup first.</li>'
        .'</ul>',
        htmlspecialchars($dataDir, ENT_QUOTES, 'UTF-8')
    );

    $body = sprintf(
        '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>%1$s</title></head><body><h1>%1$s</h1><p>%2$s</p><div>%3$s</div></body></html>',
        htmlspecialchars($title, ENT_QUOTES, 'UTF-8'),
        htmlspecialchars(createCredentialErrorMessage($exception), ENT_QUOTES, 'UTF-8'),
        $recovery
    );

    return new Response($body, 500);
}

function renderCredentialErrorJson(DeviceCredentialException $exception): Response
{
    return new Response(
        json_encode(['ERROR' => createCredentialErrorMessage($exception)]),
        500,
        ['Content-Type' => 'application/json']
    );
}

function shouldReturnCredentialErrorJson(?array $matched, Request $request): bool
{
    if ('render_raw' === ($matched['_controller'] ?? null)) {
        return true;
    }

    return $request->query->has('doAjax')
        || $request->query->has('doAjaxAll')
        || $request->request->has('doAjax')
        || $request->request->has('doAjaxAll');
}

// Otherwise a POST can pose as a GET, passing the public-request checks and skipping CSRF.
Request::setAllowedHttpMethodOverride([]);
$request = Request::createFromGlobals();
$matched = null;

$authByPassedPages = ['login', 'change_language'];

try {
    $routes = include './includes/routes.php';
    $context = new RequestContext();
    $context->fromRequest($request);
    $matcher = new UrlMatcher($routes, $context);
    $isPublicI18nRequest = RequestHelper::isPublicI18nRequest($request);
    $restoreToken = RequestHelper::publicRestoreToken($request);
    $isPendingRestoreDownload = null !== $restoreToken
        && null !== $container->get(BackupHelper::class)->getRestoreFilePath($restoreToken);
    $matched = $matcher->match($request->getPathInfo());
    if (
        !$loggedin
        && !$isPublicI18nRequest
        && !$isPendingRestoreDownload
        && !in_array($matched['_route'], $authByPassedPages)
    ) {
        if ('render_template' === $matched['_controller']) {
            header('Location: '._BASEURL_.'login');

            exit;
        }
        ob_start();
        http_response_code(401);
        echo 'You must be logged in to perform this action';

        exit;
    }

    if ($loggedin && RequestHelper::isLegacyMutationRequest($request, $matched['_route'], $matched['action'] ?? null)) {
        $response = new Response('Method Not Allowed', 405);
    } elseif ($request->isMethod('POST') && !RequestHelper::hasValidCsrfToken($request)) {
        $response = new Response('Invalid CSRF token', 403);
    } else {
        unset($_POST[RequestHelper::CSRF_TOKEN_FIELD]);
        $request->attributes->add($matched);
        $request->attributes->add([
            'loggedin' => $loggedin,
            'docker' => $docker,
            'Config' => $Config,
            'container' => $container,
            'lang' => $lang,
            'page' => $matched['_route'],
        ]);
        $response = call_user_func($request->attributes->get('_controller'), $request);
    }
} catch (DeviceCredentialException $exception) {
    $response = shouldReturnCredentialErrorJson($matched, $request)
        ? renderCredentialErrorJson($exception)
        : renderCredentialErrorPage($exception);
} catch (ResourceNotFoundException $exception) {
    $response = new Response('Not Found', 404);
} catch (MethodNotAllowedException $exception) {
    $response = new Response('Method Not Allowed', 405);
} catch (Exception $exception) {
    if ($debug) {
        $whoops = new Run();
        $whoops->allowQuit(false);
        $whoops->writeToOutput(false);
        $whoops->pushHandler(new PrettyPageHandler());
        $response = new Response($whoops->handleException($exception), 500);
    } else {
        $response = new Response('Internal Server Error', 500);
    }
}

$response->send();

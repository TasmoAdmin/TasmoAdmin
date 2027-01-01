<?php

declare(strict_types=1);

namespace Tests\TasmoAdmin\Helper;

use PHPUnit\Framework\TestCase;
use Symfony\Component\HttpFoundation\Request;
use TasmoAdmin\Authentication\AuthenticationManager;
use TasmoAdmin\Config;
use TasmoAdmin\Helper\LoginFormHandler;
use TasmoAdmin\Helper\LoginHelper;

class LoginFormHandlerTest extends TestCase
{
    public function testCsrfValidationFails(): void
    {
        $request = Request::create('/', 'POST', ['username' => 'user', 'password' => 'pass', 'login' => '']);
        $config = $this->createMock(Config::class);
        $loginHelper = $this->createMock(LoginHelper::class);
        $auth = $this->createMock(AuthenticationManager::class);

        $handler = new LoginFormHandler($config, $loginHelper, $auth);
        $result = $handler->handle($request, false);

        self::assertFalse($result->success);
        self::assertFalse($result->shouldRedirect);
        self::assertStringContainsString('CSRF', $result->errorMessage);
    }

    public function testNoActionWhenEmpty(): void
    {
        $request = Request::create('/', 'GET');
        $config = $this->createMock(Config::class);
        $loginHelper = $this->createMock(LoginHelper::class);
        $auth = $this->createMock(AuthenticationManager::class);

        $handler = new LoginFormHandler($config, $loginHelper, $auth);
        $result = $handler->handle($request, false);

        self::assertFalse($result->success);
        self::assertFalse($result->shouldRedirect);
        self::assertNull($result->errorMessage);
    }
}

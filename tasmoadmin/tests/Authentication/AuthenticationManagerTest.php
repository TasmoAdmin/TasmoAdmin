<?php

declare(strict_types=1);

namespace Tests\TasmoAdmin\Authentication;

use PHPUnit\Framework\TestCase;
use TasmoAdmin\Authentication\AuthenticationManager;
use TasmoAdmin\Authentication\AuthResult;
use TasmoAdmin\Config;

class AuthenticationManagerTest extends TestCase
{
    protected function setUp(): void
    {
        unset($_SESSION['login']);
        putenv('NO_AUTH');
    }

    protected function tearDown(): void
    {
        $this->setUp();
    }

    public function testRejectsAnonymousRequest(): void
    {
        self::assertEquals(new AuthResult(false), $this->manager('1')->authenticate());
    }

    public function testAcceptsLoggedInSession(): void
    {
        $_SESSION['login'] = '1';

        self::assertEquals(
            new AuthResult(true, AuthResult::METHOD_SESSION, 'test-user'),
            $this->manager('1')->authenticate()
        );
    }

    public function testAcceptsEveryoneWhenLoginIsDisabled(): void
    {
        self::assertEquals(new AuthResult(true, AuthResult::METHOD_NONE), $this->manager('0')->authenticate());
    }

    public function testAcceptsEveryoneWithNoAuth(): void
    {
        putenv('NO_AUTH=true');

        self::assertEquals(new AuthResult(true, AuthResult::METHOD_NONE), $this->manager('1')->authenticate());
    }

    private function manager(string $loginSetting): AuthenticationManager
    {
        $config = $this->createMock(Config::class);
        $config->method('read')->willReturnMap([
            ['login', $loginSetting],
            ['username', 'test-user'],
        ]);

        return new AuthenticationManager($config);
    }
}

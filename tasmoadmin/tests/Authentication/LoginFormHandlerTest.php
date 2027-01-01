<?php

namespace Tests\TasmoAdmin\Authentication;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use TasmoAdmin\Authentication\AuthenticationManager;
use TasmoAdmin\Authentication\LoginFormHandler;
use TasmoAdmin\Authentication\LoginOutcome;
use TasmoAdmin\Config;
use TasmoAdmin\Helper\LoginHelper;

class LoginFormHandlerTest extends TestCase
{
    /**
     * @param array<string, mixed> $input
     */
    #[DataProvider('submissions')]
    public function testHandle(string $storedPassword, array $input, LoginOutcome $expected, int $writes): void
    {
        $config = $this->createMock(Config::class);
        $config->method('read')->willReturnMap([
            ['username', '' === $storedPassword ? '' : 'admin'],
            ['password', $storedPassword],
        ]);
        $config->expects($this->exactly($writes))->method('write');

        $auth = $this->createMock(AuthenticationManager::class);
        $auth->expects($this->exactly(LoginOutcome::Success === $expected ? 1 : 0))->method('logIn');

        $handler = new LoginFormHandler(new LoginHelper($config), $auth);

        self::assertSame($expected, $handler->handle($input));
    }

    public static function submissions(): iterable
    {
        $hash = password_hash('secret', PASSWORD_DEFAULT);
        $valid = ['username' => 'admin', 'password' => 'secret'];

        yield 'login' => [$hash, $valid + ['login' => ''], LoginOutcome::Success, 0];

        yield 'wrong password' => [$hash, ['password' => 'nope', 'login' => ''] + $valid, LoginOutcome::IncorrectCredentials, 0];

        yield 'register' => ['', $valid + ['register' => ''], LoginOutcome::Success, 2];

        yield 'register when a user exists' => [$hash, ['username' => 'evil', 'register' => ''] + $valid, LoginOutcome::Ignored, 0];

        yield 'register invalid username' => ['', ['username' => 'a b', 'register' => ''] + $valid, LoginOutcome::InvalidUsername, 0];

        yield 'register empty password' => ['', ['password' => '', 'register' => ''] + $valid, LoginOutcome::Ignored, 0];

        yield 'missing password' => ['', ['username' => 'admin', 'register' => ''], LoginOutcome::Ignored, 0];

        yield 'array username' => [$hash, ['username' => ['admin'], 'login' => ''] + $valid, LoginOutcome::Ignored, 0];

        yield 'no action' => [$hash, $valid, LoginOutcome::Ignored, 0];
    }
}

<?php

namespace Tests\TasmoAdmin\Helper;

use PHPUnit\Framework\MockObject\MockObject;
use PHPUnit\Framework\TestCase;
use TasmoAdmin\Config;
use TasmoAdmin\Helper\LoginHelper;

class LoginHelperTest extends TestCase
{
    public function testRegister(): void
    {
        $configMock = $this->createMock(Config::class);
        $configMock->expects($this->exactly(2))->method('write');
        $loginHelper = new LoginHelper($configMock);
        $loginHelper->register('test-user', 'test-password');
    }

    public function testAuthenticateValid(): void
    {
        $loginHelper = new LoginHelper($this->configWithUser(password_hash('top-secret', PASSWORD_DEFAULT)));

        self::assertTrue($loginHelper->authenticate('test-user', 'top-secret'));
    }

    public function testAuthenticateRejectsWrongPasswordOrUsername(): void
    {
        $loginHelper = new LoginHelper($this->configWithUser(password_hash('top-secret', PASSWORD_DEFAULT)));

        self::assertFalse($loginHelper->authenticate('test-user', 'wrong-password'));
        self::assertFalse($loginHelper->authenticate('other-user', 'top-secret'));
    }

    public function testAuthenticateUpgradesLegacyMd5(): void
    {
        $configMock = $this->configWithUser(md5('top-secret'));
        $configMock->expects($this->once())->method('write');

        $loginHelper = new LoginHelper($configMock);
        self::assertTrue($loginHelper->authenticate('test-user', 'top-secret'));
    }

    public function testAuthenticateRejectsInvalidLegacyMd5WithoutUpgrading(): void
    {
        $configMock = $this->configWithUser(md5('top-secret'));
        $configMock->expects($this->never())->method('write');

        $loginHelper = new LoginHelper($configMock);
        self::assertFalse($loginHelper->authenticate('test-user', 'wrong-password'));
    }

    public function testNeedsRegistrationUntilUsernameAndPasswordAreSet(): void
    {
        $loginHelper = new LoginHelper($this->configWithUser(''));
        self::assertTrue($loginHelper->needsRegistration());
        $loginHelper = new LoginHelper($this->configWithUser('hash'));
        self::assertFalse($loginHelper->needsRegistration());
    }

    public function testIsValidUsername(): void
    {
        $configMock = $this->createMock(Config::class);
        $loginHelper = new LoginHelper($configMock);

        self::assertTrue($loginHelper->isValidUsername('user123'));
        self::assertTrue($loginHelper->isValidUsername('test_user'));
        self::assertTrue($loginHelper->isValidUsername('test-user'));
        self::assertFalse($loginHelper->isValidUsername('test user'));
        self::assertFalse($loginHelper->isValidUsername('test&user'));
        self::assertFalse($loginHelper->isValidUsername('test<user>'));
    }

    public function testRegisterStoresHashedPasswordInsteadOfPlaintext(): void
    {
        $configMock = $this->createMock(Config::class);
        $configMock->expects($this->exactly(2))
            ->method('write')
            ->willReturnCallback(static function (string $key, string $value): void {
                static $writes = [];
                $writes[$key] = $value;

                if (2 === count($writes)) {
                    TestCase::assertSame('test-user', $writes['username']);
                    TestCase::assertNotSame('test-password', $writes['password']);
                    TestCase::assertTrue(password_verify('test-password', $writes['password']));
                }
            })
        ;

        $loginHelper = new LoginHelper($configMock);
        $loginHelper->register('test-user', 'test-password');
    }

    private function configWithUser(string $storedPassword): Config&MockObject
    {
        $configMock = $this->createMock(Config::class);
        $configMock->method('read')->willReturnMap([
            ['username', 'test-user'],
            ['password', $storedPassword],
        ]);

        return $configMock;
    }
}

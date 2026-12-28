import {
  Body,
  Controller,
  Get,
  HttpCode,
  Ip,
  Patch,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { DeleteAccountDto } from './dto/delete-account.dto';
import {
  EmailDto,
  ResetPasswordDto,
  VerifyEmailDto,
} from './dto/email-code.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import type { AuthenticatedRequest } from './auth-user';

// los @Throttle son un primer freno en memoria, por IP; el tope que vale con varias copias
// del backend es el de AttemptLimitService.
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('register')
  @HttpCode(204)
  async register(@Body() registerDto: RegisterDto, @Ip() ip: string) {
    await this.authService.register(registerDto, ip);
  }

  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('login')
  login(@Body() loginDto: LoginDto, @Ip() ip: string) {
    return this.authService.login(loginDto, ip);
  }

  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('verify-email')
  @HttpCode(200)
  verifyEmail(@Body() dto: VerifyEmailDto, @Ip() ip: string) {
    return this.authService.verifyEmail(dto, ip);
  }

  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('resend-code')
  @HttpCode(204)
  async resendCode(@Body() { email }: EmailDto, @Ip() ip: string) {
    await this.authService.resendCode(email, ip);
  }

  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('forgot-password')
  @HttpCode(204)
  async forgotPassword(@Body() { email }: EmailDto, @Ip() ip: string) {
    await this.authService.forgotPassword(email, ip);
  }

  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('reset-password')
  @HttpCode(200)
  resetPassword(@Body() dto: ResetPasswordDto, @Ip() ip: string) {
    return this.authService.resetPassword(dto, ip);
  }

  @UseGuards(JwtAuthGuard)
  @Post('refresh')
  @HttpCode(200)
  refresh(@Request() req: AuthenticatedRequest) {
    return this.authService.refresh(req.user.userId);
  }

  @UseGuards(JwtAuthGuard)
  @Get('profile')
  getProfile(@Request() req: AuthenticatedRequest) {
    return this.authService.getProfile(req.user.userId);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('profile')
  updateProfile(
    @Body() dto: UpdateProfileDto,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.authService.updateProfile(req.user.userId, dto);
  }

  // mismo límite que el login, para que no se pueda adivinar la contraseña actual.
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @UseGuards(JwtAuthGuard)
  @Post('password')
  @HttpCode(200)
  changePassword(
    @Body() dto: ChangePasswordDto,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.authService.changePassword(req.user.userId, dto);
  }

  // POST y no DELETE porque la contraseña va en el cuerpo. Mismo límite que el login.
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @UseGuards(JwtAuthGuard)
  @Post('delete-account')
  @HttpCode(204)
  async deleteAccount(
    @Body() dto: DeleteAccountDto,
    @Request() req: AuthenticatedRequest,
  ) {
    await this.authService.deleteAccount(req.user.userId, dto);
  }
}

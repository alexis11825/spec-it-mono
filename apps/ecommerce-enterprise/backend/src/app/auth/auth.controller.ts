import { Controller, Post, Body, Get, Query, UseGuards, Req, Res } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { MfaService } from './mfa.service';
import { LoginDto } from './dto/login.dto';
import { RegistrarDto } from './dto/registrar.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { LogoutDto } from './dto/logout.dto';
import { JwtAuthGuard } from './jwt-auth.guard';
import { CookieOptions, generarCookieAuth } from './cookie.util';

@ApiTags('Autenticación')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly mfaService: MfaService,
  ) {}

  @Throttle({ default: { ttl: 60000, limit: 5 } })
  @Post('login')
  @ApiOperation({ summary: 'Iniciar sesión' })
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: any) {
    const resultado = await this.authService.login(dto);

    generarCookieAuth(res, resultado.access_token, resultado.refresh_token);
    return { usuario: resultado.usuario };
  }

  @Throttle({ default: { ttl: 60000, limit: 5 } })
  @Post('register')
  @ApiOperation({ summary: 'Registrar nuevo usuario' })
  async registrar(@Body() dto: RegistrarDto) {
    return this.authService.registrar(dto);
  }

  @Get('verify')
  @ApiOperation({ summary: 'Verificar email con token de activación' })
  async verificarEmail(@Query('token') token: string) {
    return this.authService.verificarEmail(token);
  }

  @Throttle({ default: { ttl: 60000, limit: 3 } })
  @Post('resend-verification')
  @ApiOperation({ summary: 'Reenviar email de verificación' })
  async reenviarVerificacion(@Body('email') email: string) {
    return this.authService.reenviarVerificacion(email);
  }

  @Get('invitacion')
  @ApiOperation({ summary: 'Validar un token de invitación al panel' })
  async validarInvitacion(@Query('token') token: string) {
    return this.authService.validarInvitacion(token);
  }

  @Throttle({ default: { ttl: 60000, limit: 5 } })
  @Post('invitacion')
  @ApiOperation({ summary: 'Aceptar la invitación al panel y definir la contraseña' })
  async aceptarInvitacion(@Body() body: { token: string; password: string }) {
    return this.authService.aceptarInvitacion(body);
  }

  @Throttle({ default: { ttl: 60000, limit: 10 } })
  @Post('refresh')
  @ApiOperation({ summary: 'Refrescar token de acceso' })
  async refrescar(@Req() req: any, @Res({ passthrough: true }) res: any) {
    const refreshToken = req.cookies?.refresh_token;
    const resultado = await this.authService.refrescar(refreshToken);
    generarCookieAuth(res, resultado.access_token, resultado.refresh_token);
    return { usuario: resultado.usuario };
  }

  @UseGuards(JwtAuthGuard)
  @Get('profile')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Obtener perfil del usuario autenticado' })
  obtenerPerfil(@Req() req: any) {
    return this.authService.obtenerPerfil(req.user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('logout')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cerrar sesión y revocar tokens' })
  async cerrarSesion(@Req() req: any, @Res({ passthrough: true }) res: any) {
    const accessToken = req.cookies?.access_token
      || (req.headers?.authorization ? req.headers.authorization.replace('Bearer ', '') : '');
    const refreshToken = req.cookies?.refresh_token;
    await this.authService.cerrarSesion(accessToken, refreshToken);
    res.clearCookie('access_token', CookieOptions);
    res.clearCookie('refresh_token', CookieOptions);
    return { cerrado: true };
  }

  @Throttle({ default: { ttl: 60000, limit: 3 } })
  @Post('forgot-password')
  @ApiOperation({ summary: 'Solicitar recuperación de contraseña' })
  async forgotPassword(@Body('email') email: string) {
    return this.authService.solicitarResetPassword(email);
  }

  @Post('reset-password')
  @ApiOperation({ summary: 'Restablecer contraseña con token de recuperación' })
  async resetPassword(@Body() body: { token: string; newPassword: string }) {
    return this.authService.resetPassword(body.token, body.newPassword);
  }

  @UseGuards(JwtAuthGuard)
  @Post('mfa/setup')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Configurar MFA (genera secreto TOTP)' })
  configurarMfa(@Req() req: any) {
    return this.mfaService.configurarMfa(req.user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('mfa/verify')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Verificar código MFA y completar login' })
  verificarMfa(@Body() body: { code: string }, @Req() req: any) {
    return this.mfaService.verificarCodigo(req.user.totpSecret, body.code);
  }

  @UseGuards(JwtAuthGuard)
  @Post('mfa/enable')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Activar MFA tras verificar código' })
  activarMfa(@Body() body: { code: string }, @Req() req: any) {
    return this.mfaService.activarMfa(req.user.id, body.code);
  }

  @UseGuards(JwtAuthGuard)
  @Post('mfa/disable')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Desactivar MFA (requiere contraseña y código MFA actual)' })
  desactivarMfa(@Body() body: { password: string; code: string }, @Req() req: any) {
    return this.mfaService.desactivarMfa(req.user.id, body.password, body.code);
  }
}

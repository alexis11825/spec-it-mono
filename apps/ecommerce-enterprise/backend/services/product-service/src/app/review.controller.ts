import { Controller, Get, Post, Delete, Param, Body, UsePipes, ValidationPipe, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Public } from '@project/service-auth';
import { ReviewService } from './review.service';
import { CrearResenaDto } from './dto/crear-resena.dto';

@ApiTags('Reseñas')
@Controller('reviews')
export class ReviewController {
  constructor(private readonly reviewService: ReviewService) {}

  @Get()
  @ApiOperation({ summary: 'Listar todas las reseñas (moderación admin)' })
  obtenerTodos() {
    return this.reviewService.obtenerTodos();
  }

  @Public()
  @Get('product/:productId')
  @ApiOperation({ summary: 'Obtener reseñas de un producto' })
  obtenerPorProducto(@Param('productId') productId: string) {
    return this.reviewService.obtenerPorProducto(+productId);
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Obtener reseña por ID' })
  obtenerPorId(@Param('id') id: string) {
    return this.reviewService.obtenerPorId(+id);
  }

  @Post()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Crear una reseña' })
  @UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
  crear(@Body() dto: CrearResenaDto) {
    return this.reviewService.crear(dto);
  }

  @Delete(':id')
  @ApiBearerAuth()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Eliminar una reseña' })
  eliminar(@Param('id') id: string) {
    return this.reviewService.eliminar(+id);
  }
}

import { Component, ChangeDetectionStrategy, inject, signal, computed } from '@angular/core';
import { FormsModule, ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { AuthService } from '../../core/services/auth.service';
import { UserProfileService } from '../../core/services/user-profile.service';
import { ToastrService } from '../../core/services/toastr.service';
import { IDireccionUsuario, PROVINCIAS_CUBA } from '../../core/interfaces';
import { TransPipe, TranslationService } from '../../core/i18n';

@Component({
  selector: 'app-profile',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ReactiveFormsModule, TransPipe],
  template: `
    <div class="max-w-3xl mx-auto py-8">
      <h1 class="text-3xl font-bold mb-8">{{ 'profile.title' | trans }}</h1>

      <!-- Datos personales -->
      <div class="bg-white rounded-lg shadow-md p-6 mb-6">
        <h2 class="text-xl font-bold mb-4">{{ 'profile.personalData' | trans }}</h2>
        <form (ngSubmit)="guardarPerfil()" [formGroup]="profileForm" class="space-y-4">
          <!-- Avatar -->
          <div class="flex items-center gap-4 mb-4">
            <div class="w-20 h-20 rounded-full bg-blue-600 flex items-center justify-center text-white text-3xl font-bold overflow-hidden flex-shrink-0">
              @if (avatarPreview()) {
                <img loading="lazy" [src]="avatarPreview()" alt="Avatar" class="w-full h-full object-cover" />
              } @else {
                {{ inicialNombre() }}
              }
            </div>
            <div>
              <label class="bg-gray-100 hover:bg-gray-200 text-gray-700 px-4 py-2 rounded-lg cursor-pointer inline-block text-sm font-medium">
                {{ 'profile.changePhoto' | trans }}
                <input type="file" accept="image/*" class="hidden" (change)="onAvatarChange($event)" />
              </label>
              <p class="text-xs text-gray-500 mt-1">{{ 'profile.imageHint' | trans }}</p>
            </div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label for="perfil-nombre" class="block text-sm font-medium mb-2">{{ 'profile.firstName' | trans }}</label>
              <input id="perfil-nombre" type="text" formControlName="nombre"
                class="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-blue-500 focus:border-transparent" />
              @if (profileForm.get('nombre')?.invalid && profileForm.get('nombre')?.touched) {
                <p class="text-red-500 text-xs mt-1">{{ 'profile.firstNameError' | trans }}</p>
              }
            </div>
            <div>
              <label for="perfil-apellido" class="block text-sm font-medium mb-2">{{ 'profile.lastName' | trans }}</label>
              <input id="perfil-apellido" type="text" formControlName="apellido"
                class="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-blue-500 focus:border-transparent" />
              @if (profileForm.get('apellido')?.invalid && profileForm.get('apellido')?.touched) {
                <p class="text-red-500 text-xs mt-1">{{ 'profile.lastNameError' | trans }}</p>
              }
            </div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label for="perfil-telefono" class="block text-sm font-medium mb-2">{{ 'profile.phone' | trans }}</label>
              <input id="perfil-telefono" type="tel" formControlName="telefono" placeholder="+53 5 123 4567"
                class="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-blue-500 focus:border-transparent" />
              @if (profileForm.get('telefono')?.invalid && profileForm.get('telefono')?.touched) {
                <p class="text-red-500 text-xs mt-1">{{ 'profile.phoneError' | trans }}</p>
              }
            </div>
            <div>
              <label for="perfil-email" class="block text-sm font-medium mb-2">{{ 'profile.email' | trans }}</label>
              <input id="perfil-email" type="email" [value]="authService.usuario()?.email" disabled
                class="w-full border rounded-lg px-4 py-2 bg-gray-100 text-gray-500 cursor-not-allowed" />
            </div>
          </div>

          @if (mensaje()) {
            <div class="bg-green-50 border border-green-200 text-green-600 px-4 py-2 rounded-lg">
              {{ mensaje() }}
            </div>
          }

          <button type="submit" [disabled]="guardando()"
            class="bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700 disabled:bg-gray-400 cursor-pointer border-none font-medium">
            @if (guardando()) { {{ 'profile.saving' | trans }} } @else { {{ 'profile.updateProfile' | trans }} }
          </button>
        </form>
      </div>

      <!-- Direcciones -->
      <div class="bg-white rounded-lg shadow-md p-6">
        <div class="flex items-center justify-between mb-4">
          <h2 class="text-xl font-bold">{{ 'profile.addresses' | trans }}</h2>
          <button (click)="mostrarFormDireccion.set(true); resetDireccionForm()"
            class="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 cursor-pointer border-none text-sm font-medium">
            {{ 'profile.addAddress' | trans }}
          </button>
        </div>

        @if (direcciones().length === 0 && !mostrarFormDireccion()) {
          <p class="text-gray-500 text-center py-4">{{ 'profile.noAddresses' | trans }}</p>
        }

        <div class="space-y-3">
          @for (dir of direcciones(); track dir.alias) {
            <div class="border rounded-lg p-4 flex justify-between items-start">
              <div>
                <p class="font-medium text-gray-800">{{ dir.alias }}</p>
                <p class="text-gray-600 text-sm">{{ dir.calle }}{{ dir.numero ? ' ' + dir.numero : '' }}{{ dir.entreCalles ? ', entre ' + dir.entreCalles : '' }}</p>
                <p class="text-gray-500 text-sm">{{ dir.municipio || dir.ciudad }}, {{ dir.provincia }}, {{ dir.pais || 'Cuba' }}</p>
                @if (dir.telefono) {
                  <p class="text-gray-500 text-sm">Tel: {{ dir.telefono }}</p>
                }
              </div>
              <div class="flex gap-2">
                <button (click)="editarDireccion(dir)" class="text-blue-600 hover:text-blue-800 text-sm cursor-pointer bg-transparent border-none">{{ 'profile.edit' | trans }}</button>
                <button (click)="eliminarDireccion(dir.alias)" class="text-red-500 hover:text-red-700 text-sm cursor-pointer bg-transparent border-none">{{ 'profile.delete' | trans }}</button>
              </div>
            </div>
          }
        </div>

        <!-- Formulario nueva dirección -->
        @if (mostrarFormDireccion()) {
          <form (ngSubmit)="guardarDireccion()" class="mt-4 border rounded-lg p-4 space-y-3 bg-gray-50">
            <h3 class="font-semibold">{{ editandoAlias() ? ('profile.editAddress' | trans) : ('profile.newAddress' | trans) }}</h3>
            <div>
              <label for="dir-alias" class="block text-sm font-medium mb-1">{{ 'profile.addressAlias' | trans }}</label>
              <input id="dir-alias" type="text" [(ngModel)]="dirAlias" name="dirAlias" [placeholder]="'profile.addressAliasPlaceholder' | trans"
                class="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
            </div>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label for="dir-calle" class="block text-sm font-medium mb-1">{{ 'profile.addressStreet' | trans }}</label>
                <input id="dir-calle" type="text" [(ngModel)]="dirCalle" name="dirCalle"
                  class="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
              </div>
              <div>
                <label for="dir-numero" class="block text-sm font-medium mb-1">{{ 'profile.addressNumber' | trans }}</label>
                <input id="dir-numero" type="text" [(ngModel)]="dirNumero" name="dirNumero"
                  class="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
              </div>
            </div>
            <div>
              <label for="dir-entre-calles" class="block text-sm font-medium mb-1">{{ 'profile.addressBetweenStreets' | trans }}</label>
              <input id="dir-entre-calles" type="text" [(ngModel)]="dirEntreCalles" name="dirEntreCalles"
                class="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
            </div>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label for="dir-municipio" class="block text-sm font-medium mb-1">{{ 'profile.addressMunicipality' | trans }}</label>
                <input id="dir-municipio" type="text" [(ngModel)]="dirMunicipio" name="dirMunicipio"
                  class="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
              </div>
              <div>
                <label for="dir-provincia" class="block text-sm font-medium mb-1">{{ 'profile.addressProvince' | trans }}</label>
                <select id="dir-provincia" [(ngModel)]="dirProvincia" name="dirProvincia"
                  class="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm">
                  <option value="">{{ 'profile.addressSelectProvince' | trans }}</option>
                  @for (prov of provincias; track prov) {
                    <option [value]="prov">{{ prov }}</option>
                  }
                </select>
              </div>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label for="dir-nombre-dest" class="block text-sm font-medium mb-1">{{ 'profile.addressRecipient' | trans }}</label>
                <input id="dir-nombre-dest" type="text" [(ngModel)]="dirNombreDest" name="dirNombreDest"
                  class="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
              </div>
              <div>
                <label for="dir-telefono" class="block text-sm font-medium mb-1">{{ 'profile.addressPhone' | trans }}</label>
                <input id="dir-telefono" type="tel" [(ngModel)]="dirTelefono" name="dirTelefono"
                  class="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
              </div>
            </div>
            <div class="flex gap-2 pt-2">
              <button type="submit" [disabled]="guardandoDireccion()"
                class="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 disabled:bg-gray-400 cursor-pointer border-none text-sm font-medium">
                @if (guardandoDireccion()) { {{ 'profile.savingAddress' | trans }} } @else { {{ 'profile.saveAddress' | trans }} }
              </button>
              <button type="button" (click)="mostrarFormDireccion.set(false)"
                class="bg-gray-200 text-gray-700 px-4 py-2 rounded-lg hover:bg-gray-300 cursor-pointer border-none text-sm font-medium">
                {{ 'profile.cancel' | trans }}
              </button>
            </div>
          </form>
        }
      </div>
    </div>
  `,
})
export class ProfileComponent {
  readonly authService = inject(AuthService);
  private readonly profileService = inject(UserProfileService);
  private readonly toastr = inject(ToastrService);
  private readonly fb = inject(FormBuilder);
  private readonly t = inject(TranslationService);

  readonly provincias = PROVINCIAS_CUBA;

  readonly profileForm = this.fb.group({
    nombre: [this.authService.usuario()?.nombre || '', [Validators.required, Validators.minLength(2)]],
    apellido: [this.authService.usuario()?.apellido || '', [Validators.required, Validators.minLength(2)]],
    telefono: [this.authService.usuario()?.telefono || '', [Validators.pattern(/^[\d\s+-]{7,20}$/)]],
  });

  readonly avatarPreview = signal(this.authService.usuario()?.avatar || '');
  readonly guardando = signal(false);
  readonly mensaje = signal<string | null>(null);

  readonly direcciones = signal<IDireccionUsuario[]>(this.authService.usuario()?.direcciones || []);
  readonly mostrarFormDireccion = signal(false);
  readonly guardandoDireccion = signal(false);
  readonly editandoAlias = signal<string | null>(null);

  dirAlias = '';
  dirCalle = '';
  dirNumero = '';
  dirEntreCalles = '';
  dirMunicipio = '';
  dirProvincia = '';
  dirNombreDest = '';
  dirTelefono = '';

  readonly inicialNombre = computed(() =>
    (this.profileForm.get('nombre')?.value || 'U').charAt(0).toUpperCase()
  );

  onAvatarChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files?.length) return;
    const file = input.files[0];
    if (file.size > 2 * 1024 * 1024) {
      this.toastr.error(this.t.translate('profile.imageTooLarge'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      this.avatarPreview.set(reader.result as string);
    };
    reader.readAsDataURL(file);
  }

  async guardarPerfil(): Promise<void> {
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      this.toastr.error(this.t.translate('profile.fixErrors'));
      return;
    }
    this.guardando.set(true);
    this.mensaje.set(null);
    try {
      const userId = this.authService.usuario()?.id;
      const { nombre, apellido, telefono } = this.profileForm.value;
      const body: Record<string, any> = { nombre, apellido, telefono };
      if (this.avatarPreview() && this.avatarPreview() !== this.authService.usuario()?.avatar) {
        body['avatar'] = this.avatarPreview();
      }
      await this.profileService.actualizarPerfil(userId!, body);
      this.mensaje.set(this.t.translate('profile.saved'));
      this.toastr.exito(this.t.translate('profile.saved'));
    } catch {
      this.toastr.error(this.t.translate('profile.saveError'));
    } finally {
      this.guardando.set(false);
    }
  }

  resetDireccionForm(): void {
    this.editandoAlias.set(null);
    this.dirAlias = '';
    this.dirCalle = '';
    this.dirNumero = '';
    this.dirEntreCalles = '';
    this.dirMunicipio = '';
    this.dirProvincia = '';
    this.dirNombreDest = '';
    this.dirTelefono = '';
  }

  editarDireccion(dir: IDireccionUsuario): void {
    this.editandoAlias.set(dir.alias);
    this.dirAlias = dir.alias;
    this.dirCalle = dir.calle;
    this.dirNumero = dir.numero || '';
    this.dirEntreCalles = dir.entreCalles || '';
    this.dirMunicipio = dir.municipio || '';
    this.dirProvincia = dir.provincia;
    this.dirNombreDest = dir.nombreDestinatario || '';
    this.dirTelefono = dir.telefono || '';
    this.mostrarFormDireccion.set(true);
  }

  eliminarDireccion(alias: string): void {
    const nuevas = this.direcciones().filter(d => d.alias !== alias);
    this.direcciones.set(nuevas);
    this.guardarDireccionesEnBackend(nuevas);
  }

  async guardarDireccion(): Promise<void> {
    if (!this.dirAlias || !this.dirCalle || !this.dirProvincia) {
      this.toastr.error(this.t.translate('profile.requiredFields'));
      return;
    }

    const nuevaDir: IDireccionUsuario = {
      alias: this.dirAlias,
      calle: this.dirCalle,
      numero: this.dirNumero || undefined,
      entreCalles: this.dirEntreCalles || undefined,
      municipio: this.dirMunicipio || undefined,
      provincia: this.dirProvincia,
      nombreDestinatario: this.dirNombreDest || undefined,
      telefono: this.dirTelefono || undefined,
      pais: 'Cuba',
    };

    let actuales = this.direcciones();
    if (this.editandoAlias()) {
      actuales = actuales.filter(d => d.alias !== this.editandoAlias());
    }
    const actualizadas = [...actuales.filter(d => d.alias !== nuevaDir.alias), nuevaDir];
    this.direcciones.set(actualizadas);
    this.mostrarFormDireccion.set(false);
    await this.guardarDireccionesEnBackend(actualizadas);
  }

  private async guardarDireccionesEnBackend(direcciones: IDireccionUsuario[]): Promise<void> {
    this.guardandoDireccion.set(true);
    try {
      const userId = this.authService.usuario()?.id;
      await this.profileService.actualizarPerfil(userId!, { direcciones });
      this.toastr.exito(this.t.translate('profile.addressesUpdated'));
    } catch (e: any) {
      const detalle = e?.error?.message || e?.error?.error || e?.message || '';
      const msg = detalle
        ? `${this.t.translate('profile.addressSaveError')}: ${detalle}`
        : this.t.translate('profile.addressSaveError');
      this.toastr.error(msg);
    } finally {
      this.guardandoDireccion.set(false);
    }
  }
}

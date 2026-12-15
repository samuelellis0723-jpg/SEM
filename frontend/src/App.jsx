import { BrowserRouter } from 'react-router-dom';
import { ActualizacionPwaBanner } from './componentes/ui/ActualizacionPwaBanner.jsx';
import { I18nProveedor } from './contextos/I18nContexto.jsx';
import { OfflineProveedor } from './contextos/OfflineContexto.jsx';
import { SesionProveedor, useSesionOpcional } from './contextos/SesionContexto.jsx';
import { SocketProveedor } from './contextos/SocketContexto.jsx';
import { TemaTenantProveedor } from './contextos/TemaTenantContexto.jsx';
import { EnrutadorApp } from './rutas/EnrutadorApp.jsx';

/**
 * El canal de tiempo real solo se abre cuando hay una sesión autenticada.
 * Socket.io reutiliza la cookie httpOnly `sem_access`, así que el cliente
 * nunca manipula el JWT desde JavaScript.
 */
function TiempoRealAutenticado({ children }) {
  const sesion = useSesionOpcional();
  return (
    <SocketProveedor habilitado={Boolean(sesion?.estaAutenticado)}>{children}</SocketProveedor>
  );
}

export function App({ omitirRestauracion = false } = {}) {
  return (
    <I18nProveedor>
      <SesionProveedor omitirRestauracion={omitirRestauracion}>
        <TemaTenantProveedor>
          <OfflineProveedor>
            <TiempoRealAutenticado>
              <BrowserRouter>
                <EnrutadorApp />
                <ActualizacionPwaBanner />
              </BrowserRouter>
            </TiempoRealAutenticado>
          </OfflineProveedor>
        </TemaTenantProveedor>
      </SesionProveedor>
    </I18nProveedor>
  );
}

export default App;

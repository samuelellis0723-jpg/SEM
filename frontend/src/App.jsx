import { BrowserRouter } from 'react-router-dom';
import { I18nProveedor } from './contextos/I18nContexto.jsx';
import { OfflineProveedor } from './contextos/OfflineContexto.jsx';
import { SesionProveedor } from './contextos/SesionContexto.jsx';
import { TemaTenantProveedor } from './contextos/TemaTenantContexto.jsx';
import { EnrutadorApp } from './rutas/EnrutadorApp.jsx';

export function App({ omitirRestauracion = false } = {}) {
  return (
    <I18nProveedor>
      <SesionProveedor omitirRestauracion={omitirRestauracion}>
        <TemaTenantProveedor>
          <OfflineProveedor>
            <BrowserRouter>
              <EnrutadorApp />
            </BrowserRouter>
          </OfflineProveedor>
        </TemaTenantProveedor>
      </SesionProveedor>
    </I18nProveedor>
  );
}

export default App;

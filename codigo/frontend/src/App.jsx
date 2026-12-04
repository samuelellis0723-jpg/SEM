import { BrowserRouter } from 'react-router-dom';
import { I18nProveedor } from './contextos/I18nContexto.jsx';
import { SesionProveedor } from './contextos/SesionContexto.jsx';
import { TemaTenantProveedor } from './contextos/TemaTenantContexto.jsx';
import { EnrutadorApp } from './rutas/EnrutadorApp.jsx';

export function App() {
  return (
    <I18nProveedor>
      <SesionProveedor restaurarAlMontar={false}>
        <TemaTenantProveedor>
          <BrowserRouter>
            <EnrutadorApp />
          </BrowserRouter>
        </TemaTenantProveedor>
      </SesionProveedor>
    </I18nProveedor>
  );
}

export default App;

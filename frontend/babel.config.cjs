function transformarImportMetaEnv({ types: t }) {
  return {
    visitor: {
      MemberExpression(path) {
        if (
          path.get('object').isMetaProperty() &&
          path.node.object.meta.name === 'import' &&
          path.node.object.property.name === 'meta' &&
          !path.node.computed &&
          path.node.property.name === 'env'
        ) {
          path.replaceWith(t.memberExpression(t.identifier('process'), t.identifier('env')));
        }
      },
    },
  };
}

module.exports = {
  presets: [
    ['@babel/preset-env', { targets: { node: 'current' } }],
    ['@babel/preset-react', { runtime: 'automatic' }],
  ],
  plugins: [transformarImportMetaEnv],
};

import React from 'react';
import {screen} from '@testing-library/react';
import {renderApp} from '../setup';

describe('App Component', () => {
  it('should render main app element', () => {
    renderApp();
    expect(screen.getByText('Vega-Lite')).toBeInTheDocument();
  });

  it('shows the chart controls without a compile error for the starter spec', () => {
    const {container} = renderApp();

    expect(container.querySelector('#error-indicator')).not.toBeInTheDocument();
    expect(container.querySelector('.fullscreen-open')).toBeInTheDocument();
  });
});

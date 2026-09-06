import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import { toUserMessage } from '../../utils/errors';

interface ScreenErrorBoundaryState {
  error: Error | null;
}

interface ScreenErrorBoundaryProps {
  children: React.ReactNode;
}

const ErrorFallback: React.FC<{ error: Error; onReset: () => void }> = ({ error, onReset }) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={styles.wrapper}>
      <Text style={styles.title}>Нешто тргна наопаку</Text>
      <Text style={styles.message}>{toUserMessage(error)}</Text>
      <TouchableOpacity style={styles.button} onPress={onReset}>
        <Text style={styles.buttonText}>Обиди се повторно</Text>
      </TouchableOpacity>
    </View>
  );
};

export class ScreenErrorBoundary extends React.Component<ScreenErrorBoundaryProps, ScreenErrorBoundaryState> {
  state: ScreenErrorBoundaryState = {
    error: null,
  };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Screen error:', error, info.componentStack);
  }

  handleReset = () => {
    this.setState({ error: null });
  };

  render() {
    if (this.state.error) {
      return <ErrorFallback error={this.state.error} onReset={this.handleReset} />;
    }

    return this.props.children;
  }
}

const makeStyles = (c: AppColors) => StyleSheet.create({
  wrapper: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: c.background,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: c.text,
  },
  message: {
    marginTop: 8,
    textAlign: 'center',
    color: c.textLight,
  },
  button: {
    marginTop: 16,
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: c.primary,
  },
  buttonText: {
    color: c.onPrimary,
    fontWeight: '700',
  },
});

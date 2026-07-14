import React, { useState } from 'react';
import { View, Text, StyleSheet, Image, TouchableOpacity } from 'react-native';
import { BlockedUser } from '../types/safety.types';
import { BlockUserDialog } from './block-user-dialog';

interface BlockedUserCardProps {
  user: BlockedUser;
}

export function BlockedUserCard({ user }: BlockedUserCardProps) {
  const [unblockVisible, setUnblockVisible] = useState(false);

  return (
    <View style={styles.card}>
      <View style={styles.userInfo}>
        {user.avatar_url ? (
          <Image source={{ uri: user.avatar_url }} style={styles.avatar} />
        ) : (
          <View style={styles.avatarPlaceholder} />
        )}
        <View style={styles.details}>
          <Text style={styles.name}>{user.display_name}</Text>
          <Text style={styles.level}>Level: {user.english_level}</Text>
          <Text style={styles.date}>Blocked: {new Date(user.blocked_at).toLocaleDateString()}</Text>
        </View>
      </View>

      <TouchableOpacity style={styles.unblockBtn} onPress={() => setUnblockVisible(true)}>
        <Text style={styles.unblockText}>Unblock</Text>
      </TouchableOpacity>

      <BlockUserDialog
        visible={unblockVisible}
        onClose={() => setUnblockVisible(false)}
        userId={user.blocked_user_id}
        userName={user.display_name}
        isCurrentlyBlocked={true}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#1E1E1E',
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  userInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    marginRight: 16,
  },
  avatarPlaceholder: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#333',
    marginRight: 16,
  },
  details: {
    flex: 1,
  },
  name: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#FFF',
    marginBottom: 4,
  },
  level: {
    fontSize: 14,
    color: '#CCC',
  },
  date: {
    fontSize: 12,
    color: '#888',
    marginTop: 4,
  },
  unblockBtn: {
    backgroundColor: '#333',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
  },
  unblockText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '600',
  },
});
